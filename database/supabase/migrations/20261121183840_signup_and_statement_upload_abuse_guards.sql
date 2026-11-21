-- Check new Auth identities and email changes regardless of the signup client.
create function private.reject_disposable_account_email()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_domain text := rtrim(substring(lower(btrim(new.email)) from '@([^@]+)$'), '.');
begin
  if tg_op = 'UPDATE' and new.email is not distinct from old.email then
    return new;
  end if;
  if exists (
    select 1
    from unnest(array[
      '10minutemail.com', '20minutemail.com', 'dispostable.com',
      'dropmail.me', 'emailondeck.com', 'getnada.com', 'guerrillamail.com',
      'guerrillamail.net', 'guerrillamail.org', 'guerrillamailblock.com',
      'maildrop.cc', 'mailinator.com', 'mintemail.com', 'mohmal.com',
      'sharklasers.com', 'spam4.me', 'temp-mail.org', 'tempmail.com',
      'tempmail.dev', 'tempmailo.com', 'throwawaymail.com',
      'trashmail.com', 'yopmail.com', 'yopmail.fr', 'yopmail.net'
    ]) as blocked(domain)
    where v_domain = blocked.domain or right(v_domain, length(blocked.domain) + 1) = '.' || blocked.domain
  ) then
    raise exception using errcode = '23514', message = 'disposable_email_domain';
  end if;
  return new;
end;
$$;

revoke all on function private.reject_disposable_account_email() from public, anon, authenticated;

create trigger bankverto_reject_disposable_account_email
  before insert or update of email on auth.users
  for each row execute function private.reject_disposable_account_email();

-- Keep every existing bucket unchanged and add one for new statement reservations.
create or replace function public.consume_api_quota(p_bucket text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_limit integer; v_count integer; v_window timestamptz;
begin
 if auth.uid() is null then return false; end if;
 v_limit:=case p_bucket when 'export' then 5 when 'assistant' then 10 when 'assistant_basic' then 10 when 'assistant_advanced' then 20 when 'assistant_pro' then 30 when 'processing' then 10 when 'api' then 120 when 'statement_upload' then 30 else 0 end;
 if v_limit=0 then return false; end if;
 v_window:=date_trunc('minute',clock_timestamp());
 insert into public.api_rate_buckets(user_id,bucket,window_start,requests)
 values(auth.uid(),p_bucket,v_window,0) on conflict(user_id,bucket) do nothing;
 update public.api_rate_buckets
 set requests=case when window_start=v_window then requests+1 else 1 end,window_start=v_window
 where user_id=auth.uid() and bucket=p_bucket returning requests into v_count;
 return coalesce(v_count,0)<=v_limit;
end; $$;

-- New reservations pass through this trigger even when invoked through an RPC.
-- Resuming a saved upload reuses its document and does not take another slot.
create function private.enforce_statement_upload_burst()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.consume_api_quota('statement_upload') then
    raise sqlstate 'PT429' using message = 'statement_upload_rate_limited';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_statement_upload_burst() from public, anon, authenticated;

create trigger bankverto_enforce_statement_upload_burst
  before insert on public.documents
  for each row execute function private.enforce_statement_upload_burst();
