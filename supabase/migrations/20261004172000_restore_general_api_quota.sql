-- Restore ordinary API requests after tier enforcement replaced this function.
create or replace function public.consume_api_quota(p_bucket text) returns boolean language plpgsql security definer set search_path=public as $$
declare v_limit integer; v_count integer; v_window timestamptz;
begin
 if auth.uid() is null then return false; end if;
 v_limit:=case p_bucket when 'export' then 5 when 'assistant' then 10 when 'assistant_basic' then 10 when 'assistant_advanced' then 20 when 'assistant_pro' then 30 when 'processing' then 10 when 'api' then 120 else 0 end;
 if v_limit=0 then return false; end if;
 v_window:=date_trunc('minute',clock_timestamp());
 -- Seed the bucket at zero, then increment it under UPDATE's row lock. This
 -- avoids relying on ON CONFLICT RETURNING semantics and keeps concurrent
 -- requests serialized on the same user/bucket row.
 insert into public.api_rate_buckets(user_id,bucket,window_start,requests)
 values(auth.uid(),p_bucket,v_window,0)
 on conflict(user_id,bucket) do nothing;
 update public.api_rate_buckets
 set requests=case when window_start=v_window then requests+1 else 1 end,
     window_start=v_window
 where user_id=auth.uid() and bucket=p_bucket
 returning requests into v_count;
 return coalesce(v_count,0)<=v_limit;
end; $$;
revoke all on function public.consume_api_quota(text) from public,anon;
grant execute on function public.consume_api_quota(text) to authenticated;

