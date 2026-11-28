-- Revalidate current CA client scope for historical export metadata and downloads.
CREATE OR REPLACE FUNCTION public.can_download_transaction_export(p_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(
  select 1 from public.exports e join public.workspaces w on w.id=e.workspace_id
  where e.storage_path=p_path and e.requested_by=auth.uid() and e.status='completed' and e.expires_at>now()
   and w.deleted_at is null and w.deletion_started_at is null
   and (w.owner_id=auth.uid() or public.is_workspace_member(w.id))
   and (
    (w.workspace_type='personal' and w.owner_id=auth.uid() and e.client_id is null)
    or (w.workspace_type='ca' and (
      (e.client_id is null and public.is_ca_workspace_manager(w.id))
      or (e.client_id is not null and public.can_access_ca_client(e.client_id)
        and exists(select 1 from public.ca_clients c where c.id=e.client_id
          and c.workspace_id=w.id and c.deletion_started_at is null))
    ))
   )
   and (e.format not in ('tally_xml','tally_xlsx') or (
    public.is_ca_workspace_manager(e.workspace_id) and public.has_plan_feature(auth.uid(),e.workspace_id,'tally_compatible_exports')
    and exists(select 1 from public.ca_clients c where c.id=e.client_id and c.workspace_id=e.workspace_id and c.status='active' and c.deletion_started_at is null)))
 );
$function$;

alter policy exports_requester_select on public.exports
using (
  (select public.is_admin()) or (
    requested_by=(select auth.uid()) and exists (
      select 1 from public.workspaces w where w.id=exports.workspace_id
        and w.deleted_at is null and w.deletion_started_at is null
        and (w.owner_id=(select auth.uid()) or public.is_workspace_member(w.id))
        and ((w.workspace_type='personal' and w.owner_id=(select auth.uid()) and exports.client_id is null)
          or (w.workspace_type='ca' and (
            (exports.client_id is null and public.is_ca_workspace_manager(w.id))
            or (exports.client_id is not null and public.can_access_ca_client(exports.client_id)
              and exists(select 1 from public.ca_clients c where c.id=exports.client_id
                and c.workspace_id=w.id and c.deletion_started_at is null))
          )))
    )
  )
);

CREATE OR REPLACE FUNCTION public.prepare_transaction_export(p_workspace_id uuid, p_format text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_client_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 v_user uuid:=auth.uid();v_feature text;v_type text;v_owner uuid;v_client uuid;v_export uuid;v_count integer;
begin
 if v_user is null then raise exception 'authentication_required'; end if;
 if not public.consume_api_quota('export') then raise exception 'api_rate_limited'; end if;
 v_feature:=case p_format when 'csv' then 'csv_export' when 'xlsx' then 'xlsx_export' when 'json' then 'json_export' else null end;
 if v_feature is null then raise exception 'invalid_export_format'; end if;
 if p_from is not null and p_to is not null and p_from>p_to then raise exception 'invalid_date_range'; end if;
 select workspace_type,owner_id into v_type,v_owner from public.workspaces where id=p_workspace_id and deleted_at is null and deletion_started_at is null;
 if v_type is null then raise exception 'workspace_not_found'; end if;
 if not public.has_plan_feature(v_user,p_workspace_id,v_feature) then raise exception 'export_access_denied'; end if;

 if v_type='personal' then
  if v_owner<>v_user and not public.is_admin() then raise exception 'export_access_denied'; end if;
  if p_client_id is not null then raise exception 'invalid_client'; end if;
 elsif v_type='ca' then
  if public.is_ca_workspace_manager(p_workspace_id) or public.is_admin() then
   if p_client_id is not null and not exists(select 1 from public.ca_clients where id=p_client_id and workspace_id=p_workspace_id) then raise exception 'invalid_client'; end if;
   v_client:=p_client_id;
  else
   select client_id into v_client from public.workspace_members where workspace_id=p_workspace_id and user_id=v_user;
   if v_client is null then raise exception 'client_access_required'; end if;
   if p_client_id is not null and p_client_id<>v_client then raise exception 'client_access_denied'; end if;
  end if;
 else raise exception 'workspace_not_found';
 end if;
 if v_client is not null and (not public.can_access_ca_client(v_client) or not exists(select 1 from public.ca_clients where id=v_client and workspace_id=p_workspace_id and deletion_started_at is null)) then raise exception 'client_access_denied'; end if;

 insert into public.exports(workspace_id,requested_by,format,status,from_date,to_date,client_id,expires_at)
 values(p_workspace_id,v_user,p_format,'queued',p_from,p_to,v_client,now()+interval '7 days') returning id into v_export;

 insert into public.export_snapshot_rows(export_id,ordinal,payload)
 select v_export,row_number() over(order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id),
  to_jsonb(t)||jsonb_build_object(
   'transaction_label',coalesce(t.manual_description,t.transaction_label),
   'amount',t.amount::text,'running_balance',t.running_balance::text,'category_name',c.name,
   'ledger_account',l.ledger_account,'tax_code',l.tax_code
  )
 from public.transactions t
 left join public.categories c on c.id=t.category_id
 left join public.ca_ledger_mappings l on l.workspace_id=t.workspace_id and l.category_id=t.category_id
 where t.workspace_id=p_workspace_id
  and (p_from is null or t.transaction_date>=p_from)
  and (p_to is null or t.transaction_date<=p_to)
  and (v_client is null or exists(
   select 1 from public.client_documents d join public.ca_clients cl on cl.id=d.client_id
   where d.document_id=t.document_id and cl.id=v_client and cl.workspace_id=p_workspace_id
  ))
 order by t.transaction_date desc,t.statement_sequence desc nulls last,t.id
 limit 100001;
 get diagnostics v_count=row_count;
 if v_count>100000 then raise exception 'export_row_limit'; end if;
 update public.exports set row_count=v_count where id=v_export;
 return v_export;
end; $function$;

-- Unposted review evidence must not become trapped behind an accounting period lock.
CREATE OR REPLACE FUNCTION public.set_review_period(p_workspace uuid, p_client uuid, p_account uuid, p_start date, p_end date, p_lock boolean, p_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_id uuid;v_family text;
begin
 if not public.can_manage_financial_workspace(p_workspace) then raise exception 'review_access_denied'; end if;
 select workspace_type into v_family from public.workspaces where id=p_workspace;
 if p_start is null or p_end is null or p_start>p_end or p_end-p_start>366 or p_lock is null then raise exception 'invalid_review_period'; end if;
 if v_family='ca' then
  if p_account is not null or not exists(select 1 from public.ca_clients where id=p_client and workspace_id=p_workspace) then raise exception 'invalid_review_scope'; end if;
 else
  if p_client is not null or not exists(select 1 from public.financial_accounts where id=p_account and workspace_id=p_workspace) then raise exception 'invalid_review_scope'; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,915));
 if p_lock then
  if exists(select 1 from public.review_periods p where p.workspace_id=p_workspace and p.reopened_at is null and p.client_id is not distinct from p_client and p.financial_account_id is not distinct from p_account and p.period_start<=p_end and p.period_end>=p_start) then raise exception 'review_period_already_locked'; end if;
  if not exists(select 1 from public.transactions t join public.documents d on d.id=t.document_id where t.workspace_id=p_workspace and t.transaction_date between p_start and p_end and ((p_account is not null and d.financial_account_id=p_account) or exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p_client))) then raise exception 'no_period_transactions'; end if;
  if exists(select 1 from public.documents d where d.workspace_id=p_workspace and ((p_account is not null and d.financial_account_id=p_account) or exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p_client)) and (d.deletion_in_progress or d.status in ('uploaded','queued','processing','awaiting_input','partial'))) then raise exception 'period_processing_in_progress'; end if;
  -- A period lock blocks manual source-row completion for the whole account/client.
  -- Include unposted evidence (including undated rows), not merely posted ledger rows.
  if exists(select 1 from public.documents d where d.workspace_id=p_workspace and
    ((p_account is not null and d.financial_account_id=p_account) or exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p_client))
    and case when jsonb_typeof(d.statement_metadata->'review_pending_rows')='array'
      then jsonb_array_length(d.statement_metadata->'review_pending_rows')>0 else false end)
  then raise exception 'unresolved_review_items'; end if;
  if exists(select 1 from public.transactions t join public.documents d on d.id=t.document_id where t.workspace_id=p_workspace and t.transaction_date between p_start and p_end and ((p_account is not null and d.financial_account_id=p_account) or exists(select 1 from public.client_documents c where c.document_id=d.id and c.client_id=p_client)) and (coalesce(t.review_required,true) or coalesce(t.category_review_required,true) or coalesce(t.merchant_name_incomplete,true))) then raise exception 'unresolved_review_items'; end if;
  insert into public.review_periods(workspace_id,client_id,financial_account_id,period_start,period_end,signed_by) values(p_workspace,p_client,p_account,p_start,p_end,auth.uid()) returning id into v_id;
 else
  if length(trim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'reopen_reason_required'; end if;
  update public.review_periods set reopened_by=auth.uid(),reopened_at=now(),reopen_reason=trim(p_reason)
   where workspace_id=p_workspace and client_id is not distinct from p_client and financial_account_id is not distinct from p_account and period_start=p_start and period_end=p_end and reopened_at is null returning id into v_id;
  if v_id is null then raise exception 'review_period_not_found'; end if;
 end if;
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata) values(p_workspace,auth.uid(),case when p_lock then 'period.signed_off' else 'period.reopened' end,'review_period',v_id,jsonb_build_object('from',p_start,'to',p_end,'reason',case when p_lock then null else trim(p_reason) end));
 return v_id;
end; $function$;

-- Harden application-owned service-only and trigger routines without granting access.
alter function public.accept_ca_invitation(p_token_hash text) set search_path to public, pg_temp;
alter function public.acquire_cloudflare_ai_slot(p_limit integer) set search_path to public, pg_temp;
alter function public.apply_billing_webhook(p_event_id text, p_event_name text, p_created_at bigint, p_payload jsonb) set search_path to public, pg_temp;
alter function public.assert_financial_document_unlocked(p_document uuid, p_date date) set search_path to public, pg_temp;
alter function public.assign_ca_workspace_member_client(p_workspace_id uuid, p_user_id uuid, p_client_id uuid) set search_path to public, pg_temp;
alter function public.capture_processing_security_transition() set search_path to public, pg_temp;
alter function public.capture_workspace_membership_security_transition() set search_path to public, pg_temp;
alter function public.claim_export_job(p_export_id uuid, p_worker_id text) set search_path to public, pg_temp;
alter function public.claim_processing_job(p_job_id uuid, p_worker_id text) set search_path to public, pg_temp;
alter function public.claim_processing_jobs(p_worker_id text, p_limit integer) set search_path to public, pg_temp;
alter function public.claim_transactional_emails(p_user_id uuid) set search_path to public, pg_temp;
alter function public.complete_transactional_email(p_id uuid, p_lease uuid, p_provider_id text) set search_path to public, pg_temp;
alter function public.effective_workspace_plan(p_workspace uuid) set search_path to public, pg_temp;
alter function public.enforce_ca_seat_insert() set search_path to public, pg_temp;
alter function public.enforce_client_capacity() set search_path to public, pg_temp;
alter function public.enforce_document_page_quota(p_document_id uuid, p_page_count integer) set search_path to public, pg_temp;
alter function public.enforce_document_upload_quota() set search_path to public, pg_temp;
alter function public.enforce_monthly_upload_limit() set search_path to public, pg_temp;
alter function public.enforce_personal_budget_entitlement() set search_path to public, pg_temp;
alter function public.enforce_workspace_rule_limit() set search_path to public, pg_temp;
alter function public.enqueue_bankverto_subscription_email() set search_path to public, pg_temp;
alter function public.enqueue_bankverto_welcome() set search_path to public, pg_temp;
alter function public.finalize_document_processing(p_document_id uuid, p_workspace_id uuid, p_page_count integer, p_rows jsonb) set search_path to public, pg_temp;
alter function public.finalize_processing_job(p_job_id uuid, p_worker_id text, p_page_count integer, p_rows jsonb, p_metadata jsonb) set search_path to public, pg_temp;
alter function public.get_ca_team(p_workspace_id uuid) set search_path to public, pg_temp;
alter function public.get_ca_team_directory(p_workspace_id uuid) set search_path to public, auth, pg_temp;
alter function public.guard_client_deletion_reference() set search_path to public, pg_temp;
alter function public.guard_partial_completion() set search_path to public, pg_temp;
alter function public.guard_reviewed_client_assignment() set search_path to public, pg_temp;
alter function public.guard_reviewed_document() set search_path to public, pg_temp;
alter function public.guard_reviewed_transactions() set search_path to public, pg_temp;
alter function public.guard_workspace_deletion_write() set search_path to public, pg_temp;
alter function public.handle_new_user() set search_path to public, pg_temp;
alter function public.pause_cloudflare_ai(p_retry_after_seconds integer) set search_path to public, pg_temp;
alter function public.prepare_processing_chunks(p_job_id uuid, p_worker_id text, p_page_count integer) set search_path to public, pg_temp;
alter function public.prepare_processing_enrichment(p_job_id uuid, p_worker_id text, p_signature text) set search_path to public, pg_temp;
alter function public.prepare_statement_upload(p_document_id uuid, p_workspace_id uuid, p_filename text, p_mime_type text, p_byte_size bigint, p_sha256 text, p_client_id uuid, p_request_id uuid) set search_path to public, pg_temp;
alter function public.purge_platform_security_events() set search_path to public, pg_temp;
alter function public.record_budget_limit() set search_path to public, pg_temp;
alter function public.record_signup_consent() set search_path to public, pg_temp;
alter function public.refresh_processing_job_lease(p_job_id uuid, p_worker_id text) set search_path to public, pg_temp;
alter function public.remove_ca_workspace_member(p_workspace_id uuid, p_user_id uuid) set search_path to public, pg_temp;
alter function public.replace_document_transactions(p_document_id uuid, p_workspace_id uuid, p_rows jsonb) set search_path to public, pg_temp;
alter function public.save_budget_limit_history() set search_path to public, pg_temp;
alter function public.save_partial_date_draft(p_job uuid, p_worker text, p_sha256 text, p_draft jsonb) set search_path to public, pg_temp;
alter function public.save_processing_enrichment(p_job_id uuid, p_worker_id text, p_signature text, p_batch_index integer, p_ciphertext text, p_nonce text) set search_path to public, pg_temp;
alter function public.update_processing_job(p_job_id uuid, p_worker_id text, p_patch jsonb, p_chunk_id uuid, p_chunk_patch jsonb) set search_path to public, pg_temp;
alter function public.validate_billing_integrity() set search_path to public, pg_temp;
alter function public.validate_ca_record_scope() set search_path to public, pg_temp;
alter function public.validate_client_document_scope() set search_path to public, pg_temp;
alter function public.validate_processing_dispatch(p_job_id uuid, p_token text) set search_path to public, private, pg_temp;
alter function public.validate_workspace_member_client() set search_path to public, pg_temp;
alter function public.yield_processing_job(p_job_id uuid, p_worker_id text) set search_path to public, pg_temp;
