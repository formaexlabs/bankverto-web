revoke execute on function public.enforce_document_upload_quota() from public,anon,authenticated;
revoke execute on function public.replace_document_transactions(uuid,uuid,jsonb) from public,anon,authenticated;
revoke execute on function public.handle_new_user() from public,anon,authenticated;
revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
revoke execute on function public.validate_workspace_member_client() from public,anon,authenticated;

revoke execute on function public.is_admin() from public,anon;
revoke execute on function public.is_workspace_member(uuid) from public,anon;
revoke execute on function public.can_upload() from public,anon;
revoke execute on function public.current_personal_plan(uuid) from public,anon;
revoke execute on function public.get_effective_personal_entitlements(uuid) from public,anon;
revoke execute on function public.get_monthly_personal_usage(uuid) from public,anon;
revoke execute on function public.has_plan_feature(uuid,uuid,text) from public,anon;
revoke execute on function public.enforce_ca_workspace_limits(uuid,boolean,boolean) from public,anon;
revoke execute on function public.enforce_ca_seat_insert() from public,anon;
revoke execute on function public.get_ca_team(uuid) from public,anon;
revoke execute on function public.get_user_ca_workspaces() from public,anon;
revoke execute on function public.get_ca_workspace_usage(uuid) from public,anon;
revoke execute on function public.assign_ca_document_client(uuid,uuid) from public,anon;

grant execute on function public.can_upload() to authenticated;
grant execute on function public.current_personal_plan(uuid) to authenticated;
grant execute on function public.get_effective_personal_entitlements(uuid) to authenticated;
grant execute on function public.get_monthly_personal_usage(uuid) to authenticated;
grant execute on function public.has_plan_feature(uuid,uuid,text) to authenticated;
grant execute on function public.enforce_ca_workspace_limits(uuid,boolean,boolean) to authenticated;
grant execute on function public.enforce_ca_seat_insert() to authenticated;
grant execute on function public.get_ca_team(uuid) to authenticated;
grant execute on function public.get_user_ca_workspaces() to authenticated;
grant execute on function public.get_ca_workspace_usage(uuid) to authenticated;
grant execute on function public.assign_ca_document_client(uuid,uuid) to authenticated;

grant execute on function public.enforce_document_upload_quota() to service_role;
grant execute on function public.replace_document_transactions(uuid,uuid,jsonb) to service_role;
grant execute on function public.handle_new_user() to service_role;
grant execute on function public.rls_auto_enable() to service_role;
grant execute on function public.validate_workspace_member_client() to service_role;
