-- Metadata-only security evidence retained in the existing India-region database.
-- This is an application-layer trail, not a replacement for the infrastructure
-- logs of Vercel, Supabase, Cloudflare or other ICT systems.
create table if not exists public.platform_security_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  event_type text not null check (event_type in (
    'processing.failed','processing.password_required','processing.recovered',
    'workspace_member.added','workspace_member.removed','workspace_member.role_changed'
  )),
  workspace_id uuid,
  subject_id uuid
);
create index if not exists platform_security_events_occurred_idx
  on public.platform_security_events(occurred_at);
alter table public.platform_security_events enable row level security;
alter table public.platform_security_events force row level security;
revoke all on public.platform_security_events from public, anon, authenticated, service_role;
revoke all on sequence public.platform_security_events_id_seq from public, anon, authenticated;
grant select on public.platform_security_events to service_role;

-- Only fixed, enumerated event kinds and UUIDs can be recorded. Do not log
-- descriptions, uploads, IP addresses, user agents, prompts, secrets or PII.
create or replace function public.capture_processing_security_transition()
returns trigger
language plpgsql security definer set search_path=public
as $$
declare v_event text;
begin
  if tg_op='UPDATE' then
    if new.status is not distinct from old.status then return new; end if;
  end if;
  if new.status::text='failed' then
    v_event:='processing.failed';
  elsif new.status::text='awaiting_input' then
    v_event:='processing.password_required';
  elsif tg_op='UPDATE' and old.status::text='failed'
        and new.status::text in ('queued','processing') then
    v_event:='processing.recovered';
  end if;
  if v_event is not null then
    insert into public.platform_security_events(event_type,workspace_id,subject_id)
    values(v_event,new.workspace_id,new.id);
  end if;
  return new;
end;
$$;
revoke all on function public.capture_processing_security_transition()
  from public, anon, authenticated;
drop trigger if exists processing_security_transition_audit on public.processing_jobs;
create trigger processing_security_transition_audit
  after insert or update of status on public.processing_jobs
  for each row execute function public.capture_processing_security_transition();

create or replace function public.capture_workspace_membership_security_transition()
returns trigger
language plpgsql security definer set search_path=public
as $$
declare v_event text;
begin
  if tg_op='INSERT' then v_event:='workspace_member.added';
  elsif tg_op='DELETE' then v_event:='workspace_member.removed';
  elsif new.role is distinct from old.role then
    v_event:='workspace_member.role_changed';
  end if;
  if v_event is not null then
    insert into public.platform_security_events(event_type,workspace_id,subject_id)
    values(v_event,
           case when tg_op='DELETE' then old.workspace_id else new.workspace_id end,
           case when tg_op='DELETE' then old.user_id else new.user_id end);
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.capture_workspace_membership_security_transition()
  from public, anon, authenticated;
drop trigger if exists workspace_membership_security_audit on public.workspace_members;
create trigger workspace_membership_security_audit
  after insert or update of role or delete on public.workspace_members
  for each row execute function public.capture_workspace_membership_security_transition();

-- Keep 190 days, giving a ten-day margin above the stated 180-day baseline.
-- A predictable limit avoids indefinite metadata retention.
create or replace function public.purge_platform_security_events()
returns integer language plpgsql security definer set search_path=public
as $$
declare removed integer;
begin
  delete from public.platform_security_events
  where occurred_at < now() - interval '190 days';
  get diagnostics removed=row_count;
  return removed;
end;
$$;
revoke all on function public.purge_platform_security_events()
  from public, anon, authenticated;
grant execute on function public.purge_platform_security_events() to service_role;

-- Sole platform owner can see aggregate health, never other-user event IDs.
create or replace function public.get_platform_security_summary()
returns jsonb language plpgsql security definer set search_path=public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'not_found' using errcode='42501';
  end if;
  return (
    select jsonb_build_object(
      'total_events',count(*),
      'recent_seven_days',count(*) filter(where occurred_at >= now()-interval '7 days'),
      'recent_processing_failures',count(*) filter(
        where event_type='processing.failed' and occurred_at >= now()-interval '7 days'),
      'oldest_event',min(occurred_at),
      'latest_event',max(occurred_at),
      'target_retention_days',190
    )
    from public.platform_security_events
  );
end;
$$;
revoke all on function public.get_platform_security_summary()
  from public, anon, authenticated;
grant execute on function public.get_platform_security_summary() to authenticated;

-- Supabase Cron runs in Postgres, not an extra paid service. The schedule
-- is checked after installation; absent pg_cron this migration must fail
-- rather than silently claiming automatic maintenance.
create extension if not exists pg_cron;
select cron.schedule(
  'bankverto-security-events-retention',
  '17 3 * * *',
  'select public.purge_platform_security_events();'
);
