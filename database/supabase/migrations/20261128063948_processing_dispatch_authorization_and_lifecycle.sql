-- Preserve authorized queue retries while preventing unauthorized status disclosure and stale dispatch-token issuance.
CREATE OR REPLACE FUNCTION public.prepare_processing_dispatch(p_job_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'extensions', 'pg_temp'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
  v_document_id uuid;
  v_token text;
  v_dispatchable boolean;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  -- Check ownership before disclosing dispatchability. An absent job and a
  -- foreign job must have the same observable error.
  select j.workspace_id, j.document_id,
    j.status in ('queued', 'failed', 'awaiting_input')
      and w.deletion_started_at is null
      and not d.deletion_in_progress
      and d.source_deleted_at is null
      and j.recovery_expired_at is null
      and j.recovery_expires_at > now()
    into v_workspace_id, v_document_id, v_dispatchable
  from public.processing_jobs j
  join public.workspaces w on w.id = j.workspace_id
  join public.documents d on d.id = j.document_id and d.workspace_id = j.workspace_id
  where j.id = p_job_id
    and w.deleted_at is null;

  if v_workspace_id is null or v_document_id is null or not (
    exists (
      select 1 from public.workspaces w
      where w.id = v_workspace_id and w.owner_id = v_user_id
        and w.deleted_at is null
    )
    or public.is_ca_workspace_manager(v_workspace_id)
    or exists (
      select 1
      from public.workspaces w
      join public.documents d
        on d.id = v_document_id and d.workspace_id = w.id
      where w.id = v_workspace_id
        and w.workspace_type = 'ca'
        and w.deleted_at is null
        and d.uploaded_by = v_user_id
        and public.is_workspace_member(w.id)
        and public.can_access_ca_document(d.id)
    )
    or public.is_admin()
  ) then
    raise exception 'processing_access_denied' using errcode = '42501';
  end if;

  if v_dispatchable is not true then
    raise exception 'job_not_dispatchable' using errcode = 'P0002';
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
