revoke execute on function public.can_upload() from anon;
revoke execute on function public.current_personal_plan(uuid) from anon;
revoke execute on function public.enforce_document_page_quota(uuid, integer) from anon, authenticated;
revoke execute on function public.enforce_document_upload_quota() from anon, authenticated;
revoke execute on function public.get_effective_personal_entitlements(uuid) from anon;
revoke execute on function public.get_monthly_personal_usage(uuid) from anon;
revoke execute on function public.has_plan_feature(uuid, uuid, text) from anon;
revoke execute on function public.is_admin() from anon;
revoke execute on function public.is_workspace_member(uuid) from anon;
