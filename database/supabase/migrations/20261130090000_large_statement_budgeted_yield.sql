-- Large statements: a worker that runs out of its execution budget must be able
-- to hand the job back to the queue even when no page finished in that run
-- (every in-flight page was slow or rate limited). Progress-free yields are
-- bounded by a stall counter so a permanently failing job still terminates.
alter table public.processing_jobs
  add column if not exists stalled_yields integer not null default 0;

create or replace function public.yield_processing_job(p_job_id uuid,p_worker_id text)
returns void
language plpgsql
security definer
set search_path to public, pg_temp
as $function$
declare
  j public.processing_jobs;
  units integer;
  stalled integer;
begin
  select * into j from processing_jobs where id=p_job_id for update;
  if j.id is null or j.status<>'processing' or j.worker_id is distinct from p_worker_id or j.lease_until is null or j.lease_until<=now() then
    raise exception 'processing_lease_lost';
  end if;

  select
    (select count(*) from processing_chunks where job_id=j.id and status='completed')+
    (select count(*) from processing_enrichment_batches where job_id=j.id)
  into units;

  if units>j.continuation_units then stalled:=0; else stalled:=j.stalled_yields+1; end if;
  if stalled>=6 or j.continuations>=10000 then
    raise exception 'processing_no_checkpoint_progress';
  end if;

  update processing_jobs
  set status='queued', stage='continuing',
      continuation_units=greatest(units,continuation_units), continuations=continuations+1,
      stalled_yields=stalled,
      error_code=null, error_message=null,
      input_secret_expires_at=case
        when input_secret_expires_at>now() then now()+interval '15 minutes'
        else input_secret_expires_at
      end,
      attempts=greatest(coalesce(attempts,1)-1,0),
      worker_id=null, lease_until=null, updated_at=now()
  where id=j.id;

  update private.processing_dispatch_tokens
  set expires_at=now()+interval '2 hours'
  where job_id=j.id and expires_at>now();
end;
$function$;

revoke all on function public.yield_processing_job(uuid,text) from public,anon,authenticated;
grant execute on function public.yield_processing_job(uuid,text) to service_role;
