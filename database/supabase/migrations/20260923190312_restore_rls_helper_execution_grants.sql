
grant execute on function public.can_access_ca_client(uuid) to authenticated;
grant execute on function public.can_access_ca_document(uuid) to authenticated;
grant execute on function public.can_upload() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_workspace_member(uuid) to authenticated;
