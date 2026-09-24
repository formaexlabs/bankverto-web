drop policy if exists ca_document_requests_member on public.ca_document_requests;
drop policy if exists ca_document_requests_manager_all on public.ca_document_requests;
drop policy if exists ca_document_requests_client_select on public.ca_document_requests;
drop policy if exists ca_document_requests_client_submit on public.ca_document_requests;
create policy ca_document_requests_manager_all on public.ca_document_requests for all to authenticated
using (public.is_ca_workspace_manager(workspace_id))
with check (public.is_ca_workspace_manager(workspace_id));
create policy ca_document_requests_client_select on public.ca_document_requests for select to authenticated
using (exists (select 1 from public.workspace_members wm where wm.workspace_id=ca_document_requests.workspace_id and wm.user_id=(select auth.uid()) and wm.client_id=ca_document_requests.client_id));
create policy ca_document_requests_client_submit on public.ca_document_requests for update to authenticated
using (exists (select 1 from public.workspace_members wm where wm.workspace_id=ca_document_requests.workspace_id and wm.user_id=(select auth.uid()) and wm.client_id=ca_document_requests.client_id))
with check (status='submitted');

drop policy if exists ca_rules_member on public.ca_rules;
drop policy if exists ca_rules_manager_all on public.ca_rules;
create policy ca_rules_manager_all on public.ca_rules for all to authenticated
using (public.is_ca_workspace_manager(workspace_id))
with check (public.is_ca_workspace_manager(workspace_id));

drop policy if exists ca_reconciliation_member on public.ca_reconciliation_items;
drop policy if exists ca_reconciliation_manager_all on public.ca_reconciliation_items;
create policy ca_reconciliation_manager_all on public.ca_reconciliation_items for all to authenticated
using (public.is_ca_workspace_manager(workspace_id))
with check (public.is_ca_workspace_manager(workspace_id));

drop policy if exists ca_ledger_mappings_member on public.ca_ledger_mappings;
drop policy if exists ca_ledger_mappings_manager_all on public.ca_ledger_mappings;
create policy ca_ledger_mappings_manager_all on public.ca_ledger_mappings for all to authenticated
using (public.is_ca_workspace_manager(workspace_id))
with check (public.is_ca_workspace_manager(workspace_id));

drop policy if exists workspace_members_select on public.workspace_members;
create policy workspace_members_select on public.workspace_members for select to authenticated
using ((user_id=(select auth.uid())) or public.is_admin() or (client_id is null and public.is_workspace_member(workspace_id)));