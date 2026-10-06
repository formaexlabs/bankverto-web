CREATE OR REPLACE FUNCTION public.get_monthly_personal_usage(p_user_id uuid)
 RETURNS TABLE(upload_count bigint, page_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select count(distinct d.id),
        coalesce(sum(d.page_count),0)
 from public.documents d
 join public.workspaces w on w.id=d.workspace_id
 where p_user_id = auth.uid()
   and w.owner_id=auth.uid()
   and w.workspace_type='personal'
   and d.created_at >= date_trunc('month',now());
$function$
