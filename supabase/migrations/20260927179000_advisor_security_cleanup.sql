-- Remove direct API execution from trigger-only SECURITY DEFINER helpers.
revoke all on function public.enforce_client_capacity() from public,anon,authenticated;
revoke all on function public.enforce_personal_budget_entitlement() from public,anon,authenticated;
revoke all on function public.enforce_workspace_rule_limit() from public,anon,authenticated;
revoke all on function public.validate_ca_record_scope() from public,anon,authenticated;
revoke all on function public.validate_client_document_scope() from public,anon,authenticated;
grant execute on function public.enforce_client_capacity() to service_role;
grant execute on function public.enforce_personal_budget_entitlement() to service_role;
grant execute on function public.enforce_workspace_rule_limit() to service_role;
grant execute on function public.validate_ca_record_scope() to service_role;
grant execute on function public.validate_client_document_scope() to service_role;

-- Internal tables intentionally have no client-readable rows. Explicit deny
-- policies document that boundary while service_role continues to bypass RLS.
drop policy if exists api_rate_buckets_deny_clients on public.api_rate_buckets;
create policy api_rate_buckets_deny_clients on public.api_rate_buckets
for all to anon,authenticated using(false) with check(false);

drop policy if exists export_snapshot_rows_deny_clients on public.export_snapshot_rows;
create policy export_snapshot_rows_deny_clients on public.export_snapshot_rows
for all to anon,authenticated using(false) with check(false);

drop policy if exists nvidia_nim_rate_events_deny_clients on public.nvidia_nim_rate_events;
create policy nvidia_nim_rate_events_deny_clients on public.nvidia_nim_rate_events
for all to anon,authenticated using(false) with check(false);

do $ begin
 if to_regclass('public.processing_enrichment_batches') is not null then
  execute 'drop policy if exists processing_enrichment_batches_deny_clients on public.processing_enrichment_batches';
  execute 'create policy processing_enrichment_batches_deny_clients on public.processing_enrichment_batches for all to anon,authenticated using(false) with check(false)';
 end if;
end $;

-- Wrap auth.uid() in an initplan so it is evaluated once per statement.
drop policy if exists usage_owner_read on public.document_usage;
create policy usage_owner_read on public.document_usage for select to authenticated
using (user_id=(select auth.uid()) or public.is_ca_workspace_manager(workspace_id) or public.is_admin());

drop policy if exists documents_insert_scoped on public.documents;
create policy documents_insert_scoped on public.documents for insert to authenticated
with check (
 uploaded_by=(select auth.uid()) and public.is_workspace_member(workspace_id)
 and status='uploaded' and page_count is null
 and storage_path=workspace_id::text||'/'||id::text||'/'||regexp_replace(original_filename,'[^a-zA-Z0-9._-]','_','g')
 and byte_size>0 and byte_size<=26214400
);

drop policy if exists categories_manager_write on public.categories;
create policy categories_manager_write on public.categories for all to authenticated
using (
 public.is_ca_workspace_manager(workspace_id)
 or exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid()))
)
with check (
 public.is_ca_workspace_manager(workspace_id)
 or exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid()))
);

drop policy if exists legal_acceptance_self on public.legal_acceptances;
create policy legal_acceptance_self on public.legal_acceptances for select to authenticated
using(user_id=(select auth.uid()));

drop policy if exists support_read on public.support_requests;
create policy support_read on public.support_requests for select to authenticated
using(user_id=(select auth.uid()) or public.is_admin());

drop policy if exists support_create on public.support_requests;
create policy support_create on public.support_requests for insert to authenticated
with check(user_id=(select auth.uid()) and status='open' and response is null);

drop policy if exists personal_budgets_owner_access on public.personal_budgets;
create policy personal_budgets_owner_access on public.personal_budgets for all to authenticated
using(exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid())))
with check(created_by=(select auth.uid()) and exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid())));

drop policy if exists financial_accounts_owner_access on public.financial_accounts;
create policy financial_accounts_owner_access on public.financial_accounts for all to authenticated
using(exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid())))
with check(created_by=(select auth.uid()) and exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid())));
