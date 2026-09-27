create table public.api_rate_buckets(user_id uuid not null references auth.users(id) on delete cascade,bucket text not null,window_start timestamptz not null,requests integer not null,primary key(user_id,bucket));
alter table public.api_rate_buckets enable row level security;
revoke all on public.api_rate_buckets from anon,authenticated;
grant all on public.api_rate_buckets to service_role;
create function public.consume_api_quota(p_bucket text) returns boolean language plpgsql security definer set search_path=public as $$
declare v_limit integer; v_count integer;
begin
 if auth.uid() is null then return false; end if;
 v_limit:=case p_bucket when 'export' then 5 when 'assistant' then 10 when 'processing' then 10 when 'api' then 120 else 0 end;
 if v_limit=0 then return false; end if;
 insert into public.api_rate_buckets(user_id,bucket,window_start,requests) values(auth.uid(),p_bucket,date_trunc('minute',now()),1)
 on conflict(user_id,bucket) do update set requests=case when api_rate_buckets.window_start=excluded.window_start then api_rate_buckets.requests+1 else 1 end,window_start=excluded.window_start
 returning requests into v_count;
 return v_count<=v_limit;
end; $$;
revoke all on function public.consume_api_quota(text) from public,anon;
grant execute on function public.consume_api_quota(text) to authenticated;
