drop policy if exists categories_member_all on public.categories;

create policy categories_global_select
on public.categories
for select
using (workspace_id is null or is_workspace_member(workspace_id) or is_admin());

create policy categories_workspace_insert
on public.categories
for insert
with check (workspace_id is not null and (is_workspace_member(workspace_id) or is_admin()));

create policy categories_workspace_update
on public.categories
for update
using (workspace_id is not null and (is_workspace_member(workspace_id) or is_admin()))
with check (workspace_id is not null and (is_workspace_member(workspace_id) or is_admin()));

create policy categories_workspace_delete
on public.categories
for delete
using (workspace_id is not null and (is_workspace_member(workspace_id) or is_admin()));
