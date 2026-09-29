CREATE OR REPLACE FUNCTION public.current_personal_plan(p_user_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.id from public.billing_plans p
  where p_user_id=auth.uid() and p.code='personal_free' and p.family='personal' and p.active=true limit 1;
$function$
