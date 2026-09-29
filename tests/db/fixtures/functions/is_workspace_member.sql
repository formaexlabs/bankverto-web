CREATE OR REPLACE FUNCTION public.is_workspace_member(wid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(select 1 from public.workspace_members wm where wm.workspace_id=wid and wm.user_id=auth.uid());
$function$
