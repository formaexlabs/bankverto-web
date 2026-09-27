CREATE OR REPLACE FUNCTION public.is_ca_workspace_manager(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.workspaces w
    join public.workspace_members wm on wm.workspace_id=w.id and wm.user_id=(select auth.uid())
    where w.id=p_workspace_id
      and w.workspace_type='ca'
      and (w.owner_id=(select auth.uid()) or wm.role='admin')
  ) or public.is_admin();
$function$
