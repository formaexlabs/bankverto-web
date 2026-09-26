create schema if not exists private;

create table if not exists private.processing_dispatch_tokens (
  job_id uuid primary key references public.processing_jobs(id) on delete cascade,
  token_value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

revoke all on schema private from public, anon, authenticated;
revoke all on private.processing_dispatch_tokens from public, anon, authenticated;

create or replace function public.prepare_processing_dispatch(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
  v_token text;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select j.workspace_id into v_workspace_id
  from public.processing_jobs j
  where j.id = p_job_id
    and j.status in ('queued', 'failed', 'awaiting_input');

  if v_workspace_id is null then
    raise exception 'job_not_dispatchable' using errcode = 'P0002';
  end if;

  if not (
    exists (
      select 1 from public.workspaces w
      where w.id = v_workspace_id and w.owner_id = v_user_id
    )
    or exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = v_workspace_id
        and wm.user_id = v_user_id
        and wm.role::text in ('admin', 'owner')
    )
    or public.is_admin()
  ) then
    raise exception 'processing_access_denied' using errcode = '42501';
  end if;

  select t.token_value into v_token
  from private.processing_dispatch_tokens t
  where t.job_id = p_job_id
    and t.expires_at > now() + interval '5 minutes';

  if v_token is null then
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into private.processing_dispatch_tokens(job_id, token_value, expires_at)
    values (p_job_id, v_token, now() + interval '2 hours')
    on conflict (job_id) do update
      set token_value = excluded.token_value,
          expires_at = excluded.expires_at,
          created_at = now();
  end if;

  return v_token;
end;
$$;

create or replace function public.validate_processing_dispatch(p_job_id uuid, p_token text)
returns boolean
language sql
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from private.processing_dispatch_tokens t
    where t.job_id = p_job_id
      and t.token_value = p_token
      and t.expires_at > now()
  );
$$;

revoke all on function public.prepare_processing_dispatch(uuid) from public, anon;
grant execute on function public.prepare_processing_dispatch(uuid) to authenticated;

revoke all on function public.validate_processing_dispatch(uuid, text) from public, anon, authenticated;
grant execute on function public.validate_processing_dispatch(uuid, text) to service_role;

