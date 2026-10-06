-- Evaluate auth.uid() once per statement for the personal planning RLS policy.
-- Authorization semantics are unchanged; this removes the Supabase auth_rls_initplan warning.

drop policy if exists planning_owner on public.personal_planning_records;

create policy planning_owner on public.personal_planning_records
for all to authenticated
using (
  exists (
    select 1
    from public.workspaces w
    where w.id = personal_planning_records.workspace_id
      and w.workspace_type = 'personal'
      and w.owner_id = (select auth.uid())
  )
)
with check (
  created_by = (select auth.uid())
  and exists (
    select 1
    from public.workspaces w
    where w.id = personal_planning_records.workspace_id
      and w.workspace_type = 'personal'
      and w.owner_id = (select auth.uid())
  )
);
