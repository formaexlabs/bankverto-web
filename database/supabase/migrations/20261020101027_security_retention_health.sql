-- Owner-only operational health, not a full infrastructure-log archive.
create or replace function public.get_platform_security_summary()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_summary jsonb; v_job bigint; v_active boolean:=false;
 v_schedule text; v_last_success timestamptz; v_last_status text;
begin
 if auth.uid() is null or not public.is_admin() then
  raise exception 'not_found' using errcode='42501';
 end if;
 select jsonb_build_object(
  'total_events',count(*),
  'recent_seven_days',count(*) filter(where occurred_at>=now()-interval '7 days'),
  'recent_processing_failures',count(*) filter(where event_type='processing.failed' and occurred_at>=now()-interval '7 days'),
  'oldest_event',min(occurred_at),'latest_event',max(occurred_at),'target_retention_days',190
 ) into v_summary from public.platform_security_events;
 select jobid,active,schedule into v_job,v_active,v_schedule from cron.job
 where jobname='bankverto-security-events-retention';
 if v_job is not null then
  select max(end_time) into v_last_success from cron.job_run_details
   where jobid=v_job and status='succeeded';
  select status into v_last_status from cron.job_run_details
   where jobid=v_job order by runid desc limit 1;
 end if;
 return v_summary||jsonb_build_object(
  'retention_job_active',coalesce(v_active,false),
  'retention_last_success',v_last_success,
  'retention_latest_status',v_last_status,
  'retention_healthy',coalesce(v_active and v_schedule='17 3 * * *'
    and v_last_success>=now()-interval '26 hours'
    and v_last_status in ('succeeded','running','starting'),false)
 );
end;
$$;
revoke all on function public.get_platform_security_summary() from public,anon,authenticated;
grant execute on function public.get_platform_security_summary() to authenticated;
