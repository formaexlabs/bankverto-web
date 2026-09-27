CREATE OR REPLACE FUNCTION public.can_access_ca_document(p_document_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.documents d
    join public.workspaces w on w.id=d.workspace_id
    where d.id=p_document_id
      and w.workspace_type='ca'
      and (
        public.is_admin()
        or public.is_ca_workspace_manager(d.workspace_id)
        or exists (
          select 1
          from public.client_documents cd
          join public.workspace_members wm
            on wm.client_id=cd.client_id
           and wm.workspace_id=d.workspace_id
           and wm.user_id=(select auth.uid())
          where cd.document_id=d.id
        )
      )
  );
$function$
