-- Close direct-RPC/RLS downgrade gaps for Practice collaboration workflows.
drop policy if exists ca_document_requests_select_scoped on public.ca_document_requests;
create policy ca_document_requests_select_scoped on public.ca_document_requests
for select to authenticated
using (
  public.has_plan_feature((select auth.uid()),workspace_id,'document_requests')
  and (
    public.is_ca_workspace_manager(workspace_id)
    or (
      public.is_workspace_member(workspace_id)
      and exists(
        select 1 from public.workspace_members wm
        where wm.workspace_id=ca_document_requests.workspace_id
          and wm.user_id=(select auth.uid())
          and wm.client_id=ca_document_requests.client_id
      )
    )
  )
);

drop policy if exists ca_document_requests_update_scoped on public.ca_document_requests;
create policy ca_document_requests_update_scoped on public.ca_document_requests
for update to authenticated
using (
  public.has_plan_feature((select auth.uid()),workspace_id,'document_requests')
  and (
    public.is_ca_workspace_manager(workspace_id)
    or (
      public.is_workspace_member(workspace_id)
      and exists(
        select 1 from public.workspace_members wm
        where wm.workspace_id=ca_document_requests.workspace_id
          and wm.user_id=(select auth.uid())
          and wm.client_id=ca_document_requests.client_id
      )
    )
  )
)
with check (
  public.has_plan_feature((select auth.uid()),workspace_id,'document_requests')
  and (
    public.is_ca_workspace_manager(workspace_id)
    or (
      status='submitted'
      and public.is_workspace_member(workspace_id)
      and exists(
        select 1 from public.workspace_members wm
        where wm.workspace_id=ca_document_requests.workspace_id
          and wm.user_id=(select auth.uid())
          and wm.client_id=ca_document_requests.client_id
      )
    )
  )
);

drop policy if exists ca_document_requests_delete_manager on public.ca_document_requests;
create policy ca_document_requests_delete_manager on public.ca_document_requests
for delete to authenticated
using (
  public.is_ca_workspace_manager(workspace_id)
  and public.has_plan_feature((select auth.uid()),workspace_id,'document_requests')
);

drop policy if exists workspace_invites_manager_insert on public.workspace_invites;
create policy workspace_invites_manager_insert on public.workspace_invites
for insert to authenticated
with check (
  public.is_ca_workspace_manager(workspace_id)
  and role='user'
  and public.has_plan_feature((select auth.uid()),workspace_id,'team_roles')
);

drop policy if exists workspace_invites_manager_select on public.workspace_invites;
create policy workspace_invites_manager_select on public.workspace_invites
for select to authenticated
using (
  public.is_ca_workspace_manager(workspace_id)
  and public.has_plan_feature((select auth.uid()),workspace_id,'team_roles')
);

drop policy if exists workspace_invites_manager_delete on public.workspace_invites;
create policy workspace_invites_manager_delete on public.workspace_invites
for delete to authenticated
using (
  public.is_ca_workspace_manager(workspace_id)
  and public.has_plan_feature((select auth.uid()),workspace_id,'team_roles')
);
