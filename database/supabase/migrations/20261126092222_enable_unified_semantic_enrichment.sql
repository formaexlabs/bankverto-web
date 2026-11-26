-- Approval-gated activation schema. Do not apply until processor account review is complete.
-- Requires the separately deployed dormant foundation and approved application scope configuration.
-- An explicitly verified source-review row may be added after the initial
-- semantic traversal. Wake only an existing opted-in document, never a historical
-- non-opted-in document or a paused uncertain dispatch.
create function public.wake_semantics_for_new_row()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.document_id is not null and new.statement_sequence between 1 and 10000
    and new.direction::text in ('credit','debit')
    and nullif(btrim(new.manual_description),'') is null
    and coalesce(new.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
    and coalesce(new.category_source,'') not in ('user','manual','workspace_rule','merchant_memory') then
    update public.statement_semantic_dispatch q set state='pending',updated_at=clock_timestamp()
      where q.document_id=new.document_id and q.state='done'
      and exists(select 1 from public.documents d where d.id=new.document_id and d.workspace_id=new.workspace_id and d.status='completed'
        and not exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=d.id and a.source_sha256=d.source_sha256 and a.statement_sequence=new.statement_sequence));
  end if;
  return new;
end;
$$;
revoke all on function public.wake_semantics_for_new_row() from public,anon,authenticated;
grant execute on function public.wake_semantics_for_new_row() to service_role;
create trigger wake_semantics_for_new_row after insert on public.transactions for each row execute function public.wake_semantics_for_new_row();

-- Status is deliberately limited to the consenting uploader, not every
-- workspace member. CA uploaders must also retain the assigned client scope.
create function public.get_statement_semantic_status(p_document_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare doc public.documents%rowtype; q public.statement_semantic_dispatch%rowtype;
begin
  select d.* into doc from public.documents d join public.workspaces w on w.id=d.workspace_id
  where d.id=p_document_id and d.uploaded_by=auth.uid()
    and public.is_workspace_member(d.workspace_id)
    and (w.workspace_type='personal' or (w.workspace_type='ca' and public.can_access_ca_document(d.id)));
  if not found then return null;end if;
  select * into q from public.statement_semantic_dispatch where document_id=doc.id;
  if not found then return null;end if;
  return jsonb_build_object('state',q.state,'version',q.updated_at,
    'consented',public.statement_semantic_consent_valid(doc.id),
    'uncertain',(select count(*) from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=doc.source_sha256 and a.completed_at is null and a.skipped_at is null),
    'skipped',(select count(*) from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=doc.source_sha256 and a.skipped_at is not null));
end;
$$;

create function public.resume_statement_semantic_dispatch(p_document_id uuid,p_expected_version timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare doc public.documents%rowtype; q public.statement_semantic_dispatch%rowtype;
begin
  select d.* into doc from public.documents d join public.workspaces w on w.id=d.workspace_id
  where d.id=p_document_id and d.uploaded_by=auth.uid() and d.status='completed'
    and public.is_workspace_member(d.workspace_id)
    and (w.workspace_type='personal' or (w.workspace_type='ca' and public.can_access_ca_document(d.id)))
  for update of d;
  if not found or not public.statement_semantic_consent_valid(doc.id) then return false;end if;
  if not exists(select 1 from public.processing_jobs j where j.document_id=doc.id and j.workspace_id=doc.workspace_id and j.status='completed' and j.completed_at=doc.extracted_at) then return false;end if;
  perform public.assert_financial_document_unlocked(doc.id);
  select * into q from public.statement_semantic_dispatch where document_id=doc.id for update;
  if not found or q.state<>'interrupted' or q.updated_at is distinct from p_expected_version then return false;end if;
  -- Explicitly skip rather than replay uncertain requests. Keep the complete audit
  -- trail and leave those transactions available for ordinary manual review.
  update public.statement_semantic_ai_attempts set skipped_at=clock_timestamp(),skipped_by=auth.uid()
    where document_id=doc.id and source_sha256=doc.source_sha256 and completed_at is null and skipped_at is null;
  update public.statement_semantic_dispatch set state='pending',updated_at=clock_timestamp() where document_id=doc.id;
  return true;
end;
$$;
revoke all on function public.get_statement_semantic_status(uuid),public.resume_statement_semantic_dispatch(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.get_statement_semantic_status(uuid),public.resume_statement_semantic_dispatch(uuid,timestamptz) to authenticated;

-- Optional expanded enrichment acknowledgment is recorded by the existing authenticated
-- upload transaction, after its established workspace/uploader authorization checks.
-- Retain every existing version; the new scope supplements the original extraction notice.
alter table public.document_processing_consents drop constraint document_processing_consents_notice_version_check;
alter table public.document_processing_consents add constraint document_processing_consents_notice_version_check check (notice_version in ('2026-10-10','2026-10-10-cloudflare-1','2026-10-12-layered-2','2026-10-12-upload-action-3','2026-10-15-source-deletion-4','2026-11-21-gemma-vision-5','2026-11-22-groq-vision-6','2026-11-25-unified-semantic-1'));
CREATE OR REPLACE FUNCTION public.prepare_consented_statement_upload(p_document_id uuid, p_workspace_id uuid, p_filename text, p_mime_type text, p_byte_size bigint, p_sha256 text, p_notice_version text, p_client_id uuid DEFAULT NULL::uuid, p_request_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_user uuid := (select auth.uid()); v_result jsonb;
begin
  if v_user is null then raise exception 'authentication_required'; end if;
  if not (
    p_notice_version in ('2026-10-15-source-deletion-4','2026-11-21-gemma-vision-5', '2026-11-22-groq-vision-6','2026-11-25-unified-semantic-1')
    or (
      p_notice_version in ('2026-10-10-cloudflare-1','2026-10-12-layered-2','2026-10-12-upload-action-3')
      and now() < '2026-10-22T00:00:00Z'::timestamptz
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
  if p_notice_version='2026-11-25-unified-semantic-1' then
    insert into public.document_processing_consents(document_id,user_id,notice_version)
      values(p_document_id,v_user,'2026-11-22-groq-vision-6')
      on conflict(document_id,user_id,notice_version) do nothing;
    insert into public.statement_semantic_dispatch(document_id) values(p_document_id) on conflict(document_id) do nothing;
  end if;
  return v_result;
end; $function$;
revoke all on function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) from public,anon;
grant execute on function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) to authenticated;
