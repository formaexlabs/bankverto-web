-- Align the service-role dispatch-token minting gate with the authenticated
-- /api/process route. An active CA member can retry ONLY a document they
-- uploaded into the same active practice. Workspace managers retain their
-- normal delegation; cross-client/cross-workspace jobs remain denied.
create or replace function public.prepare_processing_dispatch(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public', 'private', 'extensions'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
  v_document_id uuid;
  v_token text;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select j.workspace_id, j.document_id
    into v_workspace_id, v_document_id
  from public.processing_jobs j
  join public.workspaces w on w.id = j.workspace_id
  where j.id = p_job_id
    and j.status in ('queued', 'failed', 'awaiting_input')
    and w.deleted_at is null;

  if v_workspace_id is null or v_document_id is null then
    raise exception 'job_not_dispatchable' using errcode = 'P0002';
  end if;

  if not (
    exists (
      select 1 from public.workspaces w
      where w.id = v_workspace_id and w.owner_id = v_user_id
        and w.deleted_at is null
    )
    or exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = v_workspace_id
        and wm.user_id = v_user_id
        and wm.role::text in ('admin', 'owner')
    )
    or exists (
      select 1
      from public.workspaces w
      join public.workspace_members wm
        on wm.workspace_id = w.id and wm.user_id = v_user_id
      join public.documents d
        on d.id = v_document_id and d.workspace_id = w.id
      where w.id = v_workspace_id
        and w.workspace_type = 'ca'
        and w.deleted_at is null
        and d.uploaded_by = v_user_id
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
    insert into private.processing_dispatch_tokens(
      job_id, token_value, expires_at
    ) values (p_job_id, v_token, now() + interval '2 hours')
    on conflict (job_id) do update
      set token_value = excluded.token_value,
          expires_at = excluded.expires_at,
          created_at = now();
  end if;

  return v_token;
end;
$function$;

-- Token minting requires an authenticated user; validation stays service-only.
revoke all on function public.prepare_processing_dispatch(uuid)
  from public, anon;
grant execute on function public.prepare_processing_dispatch(uuid)
  to authenticated, service_role;
