CREATE OR REPLACE FUNCTION public.can_access_ca_client(p_client_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.ca_clients c
    join public.workspaces w on w.id=c.workspace_id
    where c.id=p_client_id
      and w.workspace_type='ca'
      and (
        public.is_admin()
        or public.is_ca_workspace_manager(c.workspace_id)
        or exists (
          select 1 from public.workspace_members wm
          where wm.workspace_id=c.workspace_id
            and wm.user_id=(select auth.uid())
            and wm.client_id=c.id
        )
      )
  );
$function$
