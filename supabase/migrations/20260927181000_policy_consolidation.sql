-- Preserve authorization semantics while keeping one permissive policy per action.

drop policy if exists ca_document_requests_client_select on public.ca_document_requests;
drop policy if exists ca_document_requests_client_submit on public.ca_document_requests;
drop policy if exists ca_document_requests_manager_all on public.ca_document_requests;
drop policy if exists ca_document_requests_select_scoped on public.ca_document_requests;
drop policy if exists ca_document_requests_insert_manager on public.ca_document_requests;
drop policy if exists ca_document_requests_update_scoped on public.ca_document_requests;
drop policy if exists ca_document_requests_delete_manager on public.ca_document_requests;

create policy ca_document_requests_select_scoped on public.ca_document_requests
for select to authenticated
using (
 public.is_ca_workspace_manager(workspace_id)
 or exists(
  select 1 from public.workspace_members wm
  where wm.workspace_id=ca_document_requests.workspace_id
    and wm.user_id=(select auth.uid())
    and wm.client_id=ca_document_requests.client_id
 )
);

create policy ca_document_requests_insert_manager on public.ca_document_requests
for insert to authenticated
with check (public.is_ca_workspace_manager(workspace_id));

create policy ca_document_requests_update_scoped on public.ca_document_requests
for update to authenticated
using (
 public.is_ca_workspace_manager(workspace_id)
 or exists(
  select 1 from public.workspace_members wm
  where wm.workspace_id=ca_document_requests.workspace_id
    and wm.user_id=(select auth.uid())
    and wm.client_id=ca_document_requests.client_id
 )
)
with check (
 public.is_ca_workspace_manager(workspace_id)
 or (
  status='submitted'
  and exists(
   select 1 from public.workspace_members wm
   where wm.workspace_id=ca_document_requests.workspace_id
     and wm.user_id=(select auth.uid())
     and wm.client_id=ca_document_requests.client_id
  )
 )
);

create policy ca_document_requests_delete_manager on public.ca_document_requests
for delete to authenticated
using (public.is_ca_workspace_manager(workspace_id));

drop policy if exists categories_manager_write on public.categories;
drop policy if exists categories_manager_insert on public.categories;
drop policy if exists categories_manager_update on public.categories;
drop policy if exists categories_manager_delete on public.categories;

create policy categories_manager_insert on public.categories
for insert to authenticated
with check (
 public.is_ca_workspace_manager(workspace_id)
 or exists(
  select 1 from public.workspaces w
  where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid())
 )
);

create policy categories_manager_update on public.categories
for update to authenticated
using (
 public.is_ca_workspace_manager(workspace_id)
 or exists(
  select 1 from public.workspaces w
  where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid())
 )
)
with check (
 public.is_ca_workspace_manager(workspace_id)
 or exists(
  select 1 from public.workspaces w
  where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid())
 )
);

create policy categories_manager_delete on public.categories
for delete to authenticated
using (
 public.is_ca_workspace_manager(workspace_id)
 or exists(
  select 1 from public.workspaces w
  where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=(select auth.uid())
 )
);
