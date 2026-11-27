-- Separate, non-refundable anonymous trial quota. Never attach accounts, source
-- files, transaction data, storage paths, raw IPs or raw challenge tokens.
create table public.anonymous_conversion_reservations (
  ticket_digest text primary key check (ticket_digest ~ '^[0-9a-f]{64}$'),
  visitor_digest text not null check (visitor_digest ~ '^[0-9a-f]{64}$'),
  challenge_digest text not null unique check (challenge_digest ~ '^[0-9a-f]{64}$'),
  notice_version text not null check (notice_version = '2026-11-27-anonymous-preview-1'),
  created_at timestamptz not null default statement_timestamp(),
  consumed_at timestamptz
);
alter table public.anonymous_conversion_reservations enable row level security;
revoke all on table public.anonymous_conversion_reservations from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.anonymous_conversion_reservations to service_role;
create index anonymous_conversion_reservations_created_idx on public.anonymous_conversion_reservations(created_at);

-- All reservations reserve the entire five-page maximum, including abandoned
-- and failed requests. Limits are rolling across midnight. A global lock
-- serializes decisions even across instances/regions.
create function public.reserve_anonymous_conversion(
  p_ticket text, p_visitor text, p_challenge text, p_notice text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare t timestamptz := statement_timestamp();
begin
  if p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$'
    or p_visitor is null or p_visitor !~ '^[0-9a-f]{64}$'
    or p_challenge is null or p_challenge !~ '^[0-9a-f]{64}$'
    or p_notice is distinct from '2026-11-27-anonymous-preview-1' then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(781042511, 274302);
  delete from public.anonymous_conversion_reservations where created_at < t - interval '25 hours';
  if exists(select 1 from public.anonymous_conversion_reservations where challenge_digest=p_challenge or ticket_digest=p_ticket)
    or exists(select 1 from public.anonymous_conversion_reservations where visitor_digest=p_visitor and created_at > t-interval '24 hours')
    or (select count(*) from public.anonymous_conversion_reservations where created_at > t-interval '24 hours') >= 10
    or (select count(*) from public.anonymous_conversion_reservations where created_at > t-interval '10 minutes') >= 2 then
    return false;
  end if;
  insert into public.anonymous_conversion_reservations(ticket_digest,visitor_digest,challenge_digest,notice_version)
    values(p_ticket,p_visitor,p_challenge,p_notice);
  return true;
end;
$$;

-- Atomic consume before opening a file or calling AI. No refund or retry;
-- the three-minute ticket lifetime plus 300s function limit is shorter
-- than the conservative ten-minute burst window.
create function public.consume_anonymous_conversion(p_ticket text,p_visitor text,p_notice text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.anonymous_conversion_reservations
    set consumed_at=statement_timestamp()
    where ticket_digest=p_ticket and visitor_digest=p_visitor and notice_version=p_notice
      and created_at>statement_timestamp()-interval '3 minutes' and consumed_at is null;
  return found;
end;
$$;
create function public.purge_anonymous_conversion_reservations()
returns void language sql security invoker set search_path = '' as $$
  delete from public.anonymous_conversion_reservations where created_at < statement_timestamp()-interval '25 hours';
$$;
revoke all on function public.reserve_anonymous_conversion(text,text,text,text),public.consume_anonymous_conversion(text,text,text),public.purge_anonymous_conversion_reservations() from public,anon,authenticated,service_role;
grant execute on function public.reserve_anonymous_conversion(text,text,text,text),public.consume_anonymous_conversion(text,text,text),public.purge_anonymous_conversion_reservations() to service_role;
-- Existing canonical history already installs pg_cron. Run even if the
-- feature is subsequently switched off and no new trials are requested.
select cron.schedule('bankverto-anonymous-conversion-retention','17 * * * *','select public.purge_anonymous_conversion_reservations();');
