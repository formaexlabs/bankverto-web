-- Account-level, optional consent for future uploads; no historical backfill.
create table public.account_semantic_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null,
  notice_version text not null check(notice_version='2026-11-26-account-semantic-1'),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.account_semantic_preferences enable row level security;
revoke all on public.account_semantic_preferences from public,anon,authenticated;
grant select on public.account_semantic_preferences to authenticated;
create policy account_semantic_preference_self_read on public.account_semantic_preferences
  for select to authenticated using (user_id=(select auth.uid()));

-- Retain document-specific consent evidence; withdrawal is recorded, not erased.
alter table public.document_processing_consents add column semantic_revoked_at timestamptz;
create or replace function public.statement_semantic_consent_valid(p_document_id uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.documents d where d.id=p_document_id
    and exists(select 1 from public.document_processing_consents c where c.document_id=d.id and c.user_id=d.uploaded_by and c.notice_version='2026-11-25-unified-semantic-1' and c.semantic_revoked_at is null)
    and exists(select 1 from public.document_processing_consents c where c.document_id=d.id and c.user_id=d.uploaded_by and c.notice_version='2026-11-22-groq-vision-6'));
$$;
revoke all on function public.statement_semantic_consent_valid(uuid) from public,anon,authenticated;
grant execute on function public.statement_semantic_consent_valid(uuid) to service_role;

-- Only the initial signup payload seeds the option. Later user-metadata edits
-- have no effect. This is a processing choice, not an authorization role.
create function public.record_signup_semantic_preference()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.raw_user_meta_data->'semantic_enrichment_opt_in'='true'::jsonb
     and new.raw_user_meta_data->>'semantic_account_notice_version'='2026-11-26-account-semantic-1'
     and new.raw_user_meta_data->'adult_confirmed'='true'::jsonb
     and new.raw_user_meta_data->'terms_accepted'='true'::jsonb then
    insert into public.account_semantic_preferences(user_id,enabled,notice_version)
      values(new.id,true,'2026-11-26-account-semantic-1');
  end if;
  return new;
end;
$$;
revoke all on function public.record_signup_semantic_preference() from public,anon,authenticated;
create trigger record_signup_semantic_preference after insert on auth.users
  for each row execute function public.record_signup_semantic_preference();

-- Serialize changes with account-consented upload preparation. Explicit
-- withdrawal also invalidates prior document opt-ins, including old per-upload
-- consent, without erasing evidence or replaying those documents upon re-enable.
create function public.set_account_semantic_preference(p_enabled boolean,p_notice_version text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid());
begin
  if v_user is null then raise exception 'authentication_required';end if;
  if p_enabled is null or p_notice_version is distinct from '2026-11-26-account-semantic-1' then
    raise exception 'semantic_notice_required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,20261126));
  insert into public.account_semantic_preferences(user_id,enabled,notice_version)
    values(v_user,p_enabled,p_notice_version)
  on conflict(user_id) do update set enabled=excluded.enabled,notice_version=excluded.notice_version,updated_at=clock_timestamp();
  if not p_enabled then
    update public.document_processing_consents set semantic_revoked_at=clock_timestamp()
      where user_id=v_user and notice_version='2026-11-25-unified-semantic-1' and semantic_revoked_at is null;
  end if;
  return p_enabled;
end;
$$;
revoke all on function public.set_account_semantic_preference(boolean,text) from public,anon,authenticated;
grant execute on function public.set_account_semantic_preference(boolean,text) to authenticated;

-- Retire direct per-upload expanded opt-in. The old signature remains available
-- for ordinary uploads and rollback. Cached upload forms may send the retired
-- version; normalize that to the existing extraction notice without adding consent.
-- Previously opted-in documents retain their consent.
CREATE OR REPLACE FUNCTION public.prepare_consented_statement_upload(p_document_id uuid, p_workspace_id uuid, p_filename text, p_mime_type text, p_byte_size bigint, p_sha256 text, p_notice_version text, p_client_id uuid DEFAULT NULL::uuid, p_request_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_user uuid := (select auth.uid()); v_result jsonb;
begin
  if v_user is null then raise exception 'authentication_required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,20261126));
  if p_notice_version='2026-11-25-unified-semantic-1' then p_notice_version:='2026-11-22-groq-vision-6';end if;
  if p_notice_version is null or not (
    p_notice_version in ('2026-10-15-source-deletion-4','2026-11-21-gemma-vision-5', '2026-11-22-groq-vision-6')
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
  return v_result;
end; $function$;


-- The server chooses availability, the database chooses the current preference.
-- Always use the established upload authorization and quota transaction.
-- Never add expanded consent to an already-prepared / resumed document.
create function public.prepare_account_consented_statement_upload(
  p_document_id uuid,p_workspace_id uuid,p_filename text,p_mime_type text,p_byte_size bigint,
  p_sha256 text,p_notice_version text,p_client_id uuid,p_request_id uuid,p_semantic_available boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid()); v_result jsonb; v_new boolean;
begin
  if v_user is null then raise exception 'authentication_required';end if;
  if p_notice_version is null or p_notice_version='2026-11-25-unified-semantic-1' then raise exception 'processing_notice_required';end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,20261126));
  v_new:=not exists(select 1 from public.documents where id=p_document_id);
  v_result:=public.prepare_consented_statement_upload(p_document_id,p_workspace_id,p_filename,p_mime_type,p_byte_size,p_sha256,p_notice_version,p_client_id,p_request_id);
  if v_new and p_semantic_available is true and p_notice_version='2026-11-22-groq-vision-6'
     and exists(select 1 from public.account_semantic_preferences p where p.user_id=v_user and p.enabled and p.notice_version='2026-11-26-account-semantic-1') then
    insert into public.document_processing_consents(document_id,user_id,notice_version)
      values(p_document_id,v_user,'2026-11-25-unified-semantic-1') on conflict do nothing;
    insert into public.statement_semantic_dispatch(document_id) values(p_document_id) on conflict do nothing;
  end if;
  return v_result;
end;
$$;
revoke all on function public.prepare_account_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.prepare_account_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid,boolean) to authenticated;

-- Fence the persistence transaction against a simultaneous withdrawal.
create or replace function public.save_statement_semantic_batch(p_document_id uuid,p_dispatch_id uuid,p_source_sha256 text,p_batch_id uuid,p_proposals jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare doc public.documents%rowtype; p jsonb; seq integer; conf numeric; title text; ev text; cat uuid; saved integer:=0; changed integer; local_match boolean;
begin
  if jsonb_typeof(p_proposals) is distinct from 'array' or jsonb_array_length(p_proposals)>20 then raise exception 'invalid_semantic_batch';end if;
  select * into doc from public.documents where id=p_document_id and status='completed' for update;
  if not found or p_source_sha256 is null or doc.source_sha256 is distinct from p_source_sha256
    or not exists(select 1 from public.processing_jobs j where j.document_id=doc.id and j.workspace_id=doc.workspace_id and j.status='completed' and j.completed_at=doc.extracted_at)
  then return 0;end if;
  perform public.assert_financial_document_unlocked(doc.id);
  perform 1 from public.statement_semantic_dispatch q where q.document_id=doc.id and q.dispatch_id=p_dispatch_id
    and q.state='running' and q.lease_until>clock_timestamp() for update;
  if not found or not public.statement_semantic_consent_valid(doc.id) then raise exception 'semantic_dispatch_or_consent_invalid';end if;
  -- Serialize the final write with a concurrent consent withdrawal.
  -- If withdrawal committed first, this locked read observes the revocation.
  perform 1 from public.document_processing_consents c
    where c.document_id=doc.id and c.user_id=doc.uploaded_by
      and c.notice_version='2026-11-25-unified-semantic-1' and c.semantic_revoked_at is null
    for share;
  if not found then raise exception 'semantic_dispatch_or_consent_invalid';end if;

  for p in select value from jsonb_array_elements(p_proposals) loop
    if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'sequence','') !~ '^[1-9][0-9]{0,4}$' then continue;end if;
    seq:=(p->>'sequence')::integer;
    if (select count(*) from jsonb_array_elements(p_proposals) v where v->>'sequence'=p->>'sequence')<>1 then continue;end if;
    if not exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=p_source_sha256 and a.batch_id=p_batch_id and a.statement_sequence=seq and a.completed_at is null and a.skipped_at is null) then continue;end if;
    ev:=p->>'evidence';title:=p->>'title';conf:=null;cat:=null;
    if ev is null or length(ev) not between 2 and 100 or ev ~ '[0-9@<>/\\|:\[\][:cntrl:]]' then continue;end if;
    if title is null or length(title) not between 2 and 72 or title ~ '[0-9@<>/\\|[:cntrl:]]' or title ~* '^(unknown|transaction|payment|debit|credit|needs review|transaction needs review|other|uncategorized|none)$' then title:=null;end if;
    if jsonb_typeof(p->'confidence')='number' then
      conf:=(p->>'confidence')::numeric;
      if conf not between 0 and 1 then conf:=null;end if;
    end if;
    if p->'is_p2p'='false'::jsonb and p->>'kind' in ('merchant_purchase','bank_event','financial_obligation','investment','tax_or_govt','income','refund_or_reversal','cash','transfer') then
      select c.id into cat from public.categories c
      where c.workspace_id is null and c.name=p->>'category' and c.name<>'Other'
        and exists(select 1 from public.transactions t where t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=seq and
          (c.kind::text='transfer' or (c.kind::text='expense' and t.direction::text='debit') or (c.kind::text='income' and t.direction::text='credit')))
      order by c.id limit 1;
    end if;
    select exists(select 1 from public.statement_semantic_ai_attempts a where a.document_id=doc.id and a.source_sha256=p_source_sha256 and a.batch_id=p_batch_id and a.statement_sequence=seq and a.related_statement_sequence is not null) into local_match;
    if local_match then
      cat:=null; title:='Possible bank adjustment';
    end if;
    if title is null and cat is null then continue;end if;
    update public.transactions t set
      transaction_label=coalesce(title,t.transaction_label),
      category_id=case when t.category_id is null and t.category_source is null then cat else t.category_id end,
      category_source=case when t.category_id is null and t.category_source is null and cat is not null then 'ai' else t.category_source end,
      category_confidence=case when t.category_id is null and t.category_source is null and cat is not null then conf else t.category_confidence end,
      category_review_required=case when t.category_id is null and t.category_source is null and cat is not null then
        not (coalesce(conf,0)>=0.85 and exists(select 1 from public.workspaces w where w.id=doc.workspace_id and w.workspace_type='personal'))
        else t.category_review_required end,
      category_rationale=case when t.category_id is null and t.category_source is null and cat is not null then 'AI classification based on source evidence; not independently verified' else t.category_rationale end,
      ai_provider=case when local_match then t.ai_provider else coalesce(t.ai_provider,'cloudflare_workers_ai') end,
      ai_model=case when local_match then t.ai_model else coalesce(t.ai_model,'@cf/qwen/qwen3.8-27b') end
    where t.document_id=doc.id and t.workspace_id=doc.workspace_id and t.statement_sequence=seq
      and (select count(*) from public.transactions d where d.document_id=doc.id and d.workspace_id=doc.workspace_id and d.statement_sequence=seq)=1
      and nullif(btrim(t.manual_description),'') is null
      and coalesce(t.merchant_name_source,'') not in ('manual','merchant_memory','workspace_rule')
      and coalesce(t.category_source,'') not in ('user','manual','workspace_rule','merchant_memory')
      and position(lower(ev) in lower(coalesce(nullif(btrim(t.merchant_raw),''),t.description,'')))>0;
    get diagnostics changed=row_count;saved:=saved+changed;
  end loop;
  update public.statement_semantic_ai_attempts set completed_at=now()
  where document_id=doc.id and source_sha256=p_source_sha256 and batch_id=p_batch_id and completed_at is null and skipped_at is null;
  return saved;
end;
$$;
revoke all on function public.save_statement_semantic_batch(uuid,uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_statement_semantic_batch(uuid,uuid,text,uuid,jsonb) to service_role;
