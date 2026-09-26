-- CA policies evaluate these authenticated, identity-scoped helpers.
grant execute on function public.is_ca_workspace_manager(uuid) to authenticated;
grant execute on function public.can_access_ca_client(uuid) to authenticated;
grant execute on function public.can_access_ca_document(uuid) to authenticated;
