-- Allow a job to be deferred until the Workers AI daily allowance resets (00:00 UTC).
-- Same signature and grants as before; only the allowed code and the cap change.
create or replace function public.defer_processing_job(p_job_id uuid,p_worker_id text,p_after_seconds integer,p_error_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 if p_error_code not in ('ai_rate_limit_unavailable','ai_provider_http_429','daily_ai_quota_paused') then
  raise exception 'invalid_provider_backoff';
 end if;
 update public.processing_jobs set status='queued',stage='provider_backoff',
  next_attempt_at=now()+make_interval(secs=>least(greatest(coalesce(p_after_seconds,30),1),
    case when p_error_code='daily_ai_quota_paused' then 86400 else 900 end)),
  error_code=p_error_code,
  error_message=case when p_error_code='daily_ai_quota_paused'
    then 'Daily AI capacity reached. Processing resumes automatically at 05:30 AM IST.'
    else 'Provider capacity is busy; a retry is scheduled.' end,
  worker_id=null,lease_until=null,updated_at=now()
 where id=p_job_id and status='processing' and worker_id=p_worker_id and lease_until>now();
 return found;
end; $$;
revoke all on function public.defer_processing_job(uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.defer_processing_job(uuid,text,integer,text) to service_role;
