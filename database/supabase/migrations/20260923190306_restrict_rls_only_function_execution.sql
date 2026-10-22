
revoke execute on function public.can_access_ca_client(uuid) from authenticated;
revoke execute on function public.can_access_ca_document(uuid) from authenticated;
revoke execute on function public.can_upload() from authenticated;
revoke execute on function public.is_admin() from authenticated;
revoke execute on function public.is_workspace_member(uuid) from authenticated;
