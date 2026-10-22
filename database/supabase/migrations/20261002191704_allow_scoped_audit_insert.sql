
create policy audit_scoped_insert
on public.audit_logs
for insert
to authenticated
with check (
  actor_id = (select auth.uid())
  and (
    public.is_admin()
    or public.is_ca_workspace_manager(workspace_id)
    or exists (
      select 1
      from public.workspaces w
      where w.id = audit_logs.workspace_id
        and w.workspace_type = 'personal'
        and w.owner_id = (select auth.uid())
    )
  )
);
