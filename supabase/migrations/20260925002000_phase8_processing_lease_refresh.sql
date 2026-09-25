-- Phase 8: align processing leases with the queue visibility window.
-- Queue visibility is 20 minutes; keep leases slightly shorter and refresh them during long jobs.
create or replace function public.claim_processing_job(p_job_id uuid, p_worker_id text)
returns public.processing_jobs language plpgsql security definer set search_path=public as $$
declare v_job public.processing_jobs;
begin
  select * into v_job from public.processing_jobs
  where id=p_job_id
    and (status='queued' or (status='processing' and lease_until is not null and lease_until < now()))
    and coalesce(attempts,0)<5
  for update skip locked;

  if not found then
    select * into v_job from public.processing_jobs
    where id=p_job_id and status in ('completed','failed','awaiting_input','cancelled');
    return v_job;
  end if;

  update public.processing_jobs
  set status='processing',
      stage='worker_claimed',
      progress=greatest(coalesce(progress,0),5),
      attempts=coalesce(attempts,0)+1,
      worker_id=p_worker_id,
      lease_until=now()+interval '18 minutes',
      started_at=coalesce(started_at,now()),
      updated_at=now()
  where id=p_job_id
  returning * into v_job;
  return v_job;
end; $$;

create or replace function public.claim_processing_jobs(p_worker_id text,p_limit integer default 1)
returns setof public.processing_jobs language plpgsql security definer set search_path=public as $$
declare v_limit integer:=least(greatest(coalesce(p_limit,1),1),1);
begin
  return query
  with candidates as (
    select id from public.processing_jobs
    where (status='queued' or (status='processing' and lease_until is not null and lease_until < now()))
      and coalesce(attempts,0)<5
    order by created_at asc
    for update skip locked
    limit v_limit
  )
  update public.processing_jobs j
  set status='processing',
      stage='worker_claimed',
      progress=greatest(coalesce(j.progress,0),5),
      attempts=coalesce(j.attempts,0)+1,
      worker_id=p_worker_id,
      lease_until=now()+interval '18 minutes',
      started_at=coalesce(j.started_at,now()),
      updated_at=now()
  from candidates c
  where j.id=c.id
  returning j.*;
end; $$;

create or replace function public.refresh_processing_job_lease(p_job_id uuid, p_worker_id text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  update public.processing_jobs
  set lease_until=now()+interval '18 minutes', updated_at=now()
  where id=p_job_id and status='processing' and worker_id=p_worker_id;
  return found;
end; $$;

revoke all on function public.claim_processing_job(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_processing_job(uuid,text) to service_role;
revoke all on function public.claim_processing_jobs(text,integer) from public,anon,authenticated;
grant execute on function public.claim_processing_jobs(text,integer) to service_role;
revoke all on function public.refresh_processing_job_lease(uuid,text) from public,anon,authenticated;
grant execute on function public.refresh_processing_job_lease(uuid,text) to service_role;
