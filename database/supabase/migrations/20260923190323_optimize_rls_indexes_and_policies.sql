
drop index if exists public.ca_clients_workspace_id_idx;
drop index if exists public.documents_workspace_created_idx2;
drop index if exists public.transactions_document_id_idx2;

create index if not exists audit_logs_actor_id_idx on public.audit_logs(actor_id);
create index if not exists documents_uploaded_by_idx on public.documents(uploaded_by);
create index if not exists exports_requested_by_idx on public.exports(requested_by);
create index if not exists merchant_memory_category_id_idx on public.merchant_memory(category_id);
create index if not exists merchant_memory_updated_by_idx on public.merchant_memory(updated_by);
create index if not exists subscriptions_plan_id_idx on public.subscriptions(plan_id);
create index if not exists workspaces_owner_id_idx on public.workspaces(owner_id);

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles
for select to authenticated
using (((select auth.uid())=id) or (select public.is_admin()));

drop policy if exists workspaces_member_select on public.workspaces;
create policy workspaces_member_select on public.workspaces
for select to authenticated
using (((select auth.uid())=owner_id) or (select public.is_workspace_member(id)) or (select public.is_admin()));

drop policy if exists workspace_members_select on public.workspace_members;
create policy workspace_members_select on public.workspace_members
for select to authenticated
using (((select auth.uid())=user_id) or (select public.is_workspace_member(workspace_id)) or (select public.is_admin()));

drop policy if exists subscriptions_owner_select on public.subscriptions;
drop policy if exists subscriptions_workspace_select on public.subscriptions;
create policy subscriptions_select_scoped on public.subscriptions
for select to authenticated
using (((select auth.uid())=user_id) or (select public.is_admin()) or ((workspace_id is not null) and (select public.is_workspace_member(workspace_id))));

drop policy if exists payment_transactions_owner_select on public.payment_transactions;
create policy payment_transactions_owner_select on public.payment_transactions
for select to authenticated
using (((select auth.uid())=user_id) or (select public.is_admin()));

drop policy if exists payg_ledger_owner_select on public.payg_credit_ledger;
drop policy if exists payg_ledger_workspace_select on public.payg_credit_ledger;
create policy payg_ledger_select_scoped on public.payg_credit_ledger
for select to authenticated
using (((select auth.uid())=user_id) or (select public.is_admin()) or ((workspace_id is not null) and (select public.is_workspace_member(workspace_id))));
