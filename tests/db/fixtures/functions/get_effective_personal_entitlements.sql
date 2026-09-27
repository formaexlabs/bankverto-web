CREATE OR REPLACE FUNCTION public.get_effective_personal_entitlements(p_user_id uuid)
 RETURNS TABLE(plan_id uuid, plan_code text, upload_limit integer, page_limit integer, features jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.id,p.code,p.upload_limit,p.page_limit,p.features from public.billing_plans p
  where p_user_id=auth.uid() and p.code='personal_free' and p.family='personal' and p.active=true limit 1;
$function$
