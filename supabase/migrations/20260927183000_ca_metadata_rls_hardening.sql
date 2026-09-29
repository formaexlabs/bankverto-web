-- Keep CA practice administration and billing metadata out of client-portal sessions.

alter table public.subscriptions enable row level security;
drop policy if exists subscriptions_select_scoped on public.subscriptions;
create policy subscriptions_select_scoped on public.subscriptions for select to authenticated
using (
 user_id=(select auth.uid())
 or public.is_admin()
 or (workspace_id is not null and public.is_ca_workspace_manager(workspace_id))
);

alter table public.payg_credit_ledger enable row level security;
drop policy if exists payg_ledger_select_scoped on public.payg_credit_ledger;
create policy payg_ledger_select_scoped on public.payg_credit_ledger for select to authenticated
using (
 user_id=(select auth.uid())
 or public.is_admin()
 or (workspace_id is not null and public.is_ca_workspace_manager(workspace_id))
);

alter table public.workspace_invites enable row level security;
drop policy if exists workspace_invites_member_select on public.workspace_invites;
drop policy if exists workspace_invites_manager_select on public.workspace_invites;
drop policy if exists workspace_invites_manager_insert on public.workspace_invites;
drop policy if exists workspace_invites_manager_delete on public.workspace_invites;
create policy workspace_invites_manager_select on public.workspace_invites for select to authenticated
using(public.is_ca_workspace_manager(workspace_id));
create policy workspace_invites_manager_insert on public.workspace_invites for insert to authenticated
with check(public.is_ca_workspace_manager(workspace_id) and role='user');
create policy workspace_invites_manager_delete on public.workspace_invites for delete to authenticated
using(public.is_ca_workspace_manager(workspace_id));

alter table public.audit_logs enable row level security;
drop policy if exists audit_member_select on public.audit_logs;
drop policy if exists audit_scoped_select on public.audit_logs;
create policy audit_scoped_select on public.audit_logs for select to authenticated
using(
 public.is_admin()
 or public.is_ca_workspace_manager(workspace_id)
 or exists(
  select 1 from public.workspaces w
  where w.id=audit_logs.workspace_id
    and w.workspace_type='personal'
    and w.owner_id=(select auth.uid())
 )
);
revoke insert,update,delete on public.audit_logs from anon,authenticated;
grant all on public.audit_logs to service_role;

alter table public.workspace_members enable row level security;
drop policy if exists workspace_members_select on public.workspace_members;
create policy workspace_members_select on public.workspace_members for select to authenticated
using(
 user_id=(select auth.uid())
 or public.is_admin()
 or public.is_ca_workspace_manager(workspace_id)
);
