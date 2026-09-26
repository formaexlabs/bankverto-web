-- RLS policies call these helpers as the authenticated caller. Revoking EXECUTE
-- makes uploads and workspace reads fail before the policies can decide access.
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.is_admin() to authenticated;
