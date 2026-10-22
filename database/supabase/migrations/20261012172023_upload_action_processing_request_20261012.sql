-- The upload action now constitutes the specific user-triggered statement-processing request.
-- Preserve all historic per-document notice records unchanged; allow the previous
-- checkbox-based notice for already open tabs during the bounded transition.
alter table public.document_processing_consents
  drop constraint document_processing_consents_notice_version_check;
alter table public.document_processing_consents
  add constraint document_processing_consents_notice_version_check
  check (notice_version in (
    '2026-10-10',
    '2026-10-10-cloudflare-1',
    '2026-10-12-layered-2',
    '2026-10-12-upload-action-3'
  ));

create or replace function public.prepare_consented_statement_upload(
  p_document_id uuid, p_workspace_id uuid, p_filename text,
  p_mime_type text, p_byte_size bigint, p_sha256 text,
  p_notice_version text, p_client_id uuid default null, p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid := (select auth.uid()); v_result jsonb;
begin
  if v_user is null then raise exception 'authentication_required'; end if;
  if not (
    p_notice_version = '2026-10-12-upload-action-3'
    or (
      p_notice_version in ('2026-10-10-cloudflare-1','2026-10-12-layered-2')
      and now() < '2026-10-19T00:00:00Z'::timestamptz
    )
  ) then raise exception 'processing_notice_required'; end if;
  v_result := public.prepare_statement_upload(
    p_document_id,p_workspace_id,p_filename,p_mime_type,
    p_byte_size,p_sha256,p_client_id,p_request_id
  );
  if not exists (
    select 1 from public.documents d
    where d.id=p_document_id and d.uploaded_by=v_user
      and public.is_workspace_member(d.workspace_id)
  ) then raise exception 'upload_consent_access_denied'; end if;
  insert into public.document_processing_consents(document_id,user_id,notice_version)
    values(p_document_id,v_user,p_notice_version)
    on conflict(document_id,user_id,notice_version) do nothing;
  return v_result;
end; $$;
revoke all on function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) from public,anon;
grant execute on function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) to authenticated;
