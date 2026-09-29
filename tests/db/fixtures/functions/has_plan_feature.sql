CREATE OR REPLACE FUNCTION public.has_plan_feature(p_user_id uuid, p_workspace_id uuid, p_feature_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or p_user_id<>auth.uid() or p_feature_key is null then return false; end if;
  return true;
end;
$function$
