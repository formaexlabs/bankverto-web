-- Global processing gate. At most p_max_active statement jobs hold a live lease at
-- once. A standard-lane job may use at most p_max_active-1 of those slots, so a
-- paid (priority) job can always start. The check and the claim run under one
-- advisory lock, so two workers can never both take the last slot.
create or replace function public.claim_processing_job_gated(
  p_job_id uuid, p_worker_id text, p_priority boolean default false, p_max_active integer default 2)
returns jsonb
language plpgsql
security definer
set search_path to public, pg_temp
as $function$
declare
  active integer;
  allowed integer;
  j public.processing_jobs;
begin
  perform pg_advisory_xact_lock(727001);
  allowed := greatest(coalesce(p_max_active,2),1);
  if not coalesce(p_priority,false) then allowed := greatest(allowed-1,1); end if;
  select count(*) into active from public.processing_jobs
  where status='processing' and lease_until>now() and id<>p_job_id;
  if active>=allowed then
    return jsonb_build_object('busy',true);
  end if;
  j := public.claim_processing_job(p_job_id,p_worker_id);
  if j.id is null then return null; end if;
  return to_jsonb(j);
end;
$function$;

revoke all on function public.claim_processing_job_gated(uuid,text,boolean,integer) from public,anon,authenticated;
grant execute on function public.claim_processing_job_gated(uuid,text,boolean,integer) to service_role;
