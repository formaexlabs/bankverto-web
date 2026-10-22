CREATE OR REPLACE FUNCTION public.acquire_nvidia_nim_slot(p_limit integer DEFAULT 40)
 RETURNS TABLE(allowed boolean, retry_after_seconds integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit,40),1),40);
  v_count integer;
  v_oldest timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('bankverto:nvidia-nim-rate',0));
  delete from public.nvidia_nim_rate_events where occurred_at < now()-interval '60 seconds';
  select count(*), min(occurred_at) into v_count,v_oldest
  from public.nvidia_nim_rate_events where occurred_at >= now()-interval '60 seconds';
  if v_count < v_limit then
    insert into public.nvidia_nim_rate_events(occurred_at) values(now());
    return query select true,0;
    return;
  end if;
  return query select false,greatest(1,ceil(extract(epoch from ((v_oldest+interval '60 seconds')-now())))::integer);
end;
$function$;

revoke all on function public.acquire_nvidia_nim_slot(integer) from public,anon,authenticated;
grant execute on function public.acquire_nvidia_nim_slot(integer) to service_role;
