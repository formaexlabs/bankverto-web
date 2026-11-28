-- These read-only personal-plan and usage RPCs scope their results to auth.uid().
-- Their underlying tables grant authenticated SELECT and enforce RLS.
-- can_upload is also called by the documents INSERT policy; it now evaluates
-- with the authenticated caller's privileges rather than elevated privileges.
-- current_personal_plan remains SECURITY DEFINER because it calls the private
-- effective_workspace_plan helper, which is intentionally not executable by clients.
ALTER FUNCTION public.can_upload() SECURITY INVOKER;
ALTER FUNCTION public.get_effective_personal_entitlements(uuid) SECURITY INVOKER;
ALTER FUNCTION public.get_monthly_personal_usage(uuid) SECURITY INVOKER;
