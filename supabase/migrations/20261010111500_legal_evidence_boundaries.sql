-- Current deployed clients use the atomic consent wrapper. Retire the bypass.
-- The SECURITY DEFINER wrapper can still call the owner-owned implementation.
revoke all on function public.prepare_statement_upload(uuid,uuid,text,text,bigint,text,uuid,uuid) from public,anon,authenticated;

-- Request receipts and deadlines must derive from database time, not client input.
revoke insert on public.support_requests from authenticated;
grant insert(user_id,kind,message) on public.support_requests to authenticated;
create function public.stamp_support_update() returns trigger
language plpgsql set search_path=public as $$
begin
 new.updated_at:=now();
 return new;
end; $$;
revoke all on function public.stamp_support_update() from public,anon,authenticated;
create trigger stamp_support_update before update on public.support_requests
for each row execute function public.stamp_support_update();

-- Permission is an operator record backed by actual provider agreements.
-- No document, quota claim or worker job is created while it is unconfirmed.
create table public.financial_processing_permissions(
 singleton boolean primary key default true check(singleton),
 approved boolean not null default false,
 confirmed_at timestamptz,
 evidence_reference text,
 check(not approved or (confirmed_at is not null and length(trim(evidence_reference))>=8 and evidence_reference is not null))
);
insert into public.financial_processing_permissions(singleton,approved) values(true,false);
alter table public.financial_processing_permissions enable row level security;
revoke all on public.financial_processing_permissions from public,anon,authenticated;
grant select,update on public.financial_processing_permissions to service_role;
create function public.financial_ai_processing_ready() returns boolean
language sql stable security definer set search_path=public as $$
 select coalesce((select approved from public.financial_processing_permissions where singleton),false);
$$;
revoke all on function public.financial_ai_processing_ready() from public,anon;
grant execute on function public.financial_ai_processing_ready() to anon,authenticated,service_role;

create or replace function public.prepare_consented_statement_upload(p_document_id uuid,p_workspace_id uuid,p_filename text,p_mime_type text,p_byte_size bigint,p_sha256 text,p_notice_version text,p_client_id uuid default null,p_request_id uuid default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=(select auth.uid());v_result jsonb;
begin
 if v_user is null then raise exception 'authentication_required'; end if;
 if p_notice_version is distinct from '2026-10-10' then raise exception 'processing_notice_required'; end if;
 if not public.financial_ai_processing_ready() then raise exception 'financial_processing_permission_required'; end if;
 v_result:=public.prepare_statement_upload(p_document_id,p_workspace_id,p_filename,p_mime_type,p_byte_size,p_sha256,p_client_id,p_request_id);
 if not exists(select 1 from public.documents d where d.id=p_document_id and d.uploaded_by=v_user and public.is_workspace_member(d.workspace_id)) then raise exception 'upload_consent_access_denied'; end if;
 insert into public.document_processing_consents(document_id,user_id,notice_version) values(p_document_id,v_user,p_notice_version)
 on conflict(document_id,user_id,notice_version) do nothing;
 return v_result;
end; $$;

-- Retries and existing dispatch tokens cannot bypass the same permission hold.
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

  if not public.financial_ai_processing_ready() then
    raise exception 'financial_processing_permission_required';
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
  select public.financial_ai_processing_ready() and exists (
    select 1
    from private.processing_dispatch_tokens t
    where t.job_id = p_job_id
      and t.token_value = p_token
      and t.expires_at > now()
  );
$$;
