CREATE OR REPLACE FUNCTION public.get_monthly_personal_usage(p_user_id uuid)
 RETURNS TABLE(upload_count bigint, page_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select count(*)::bigint,
        coalesce(sum(u.pages),0)::bigint
 from public.document_usage u
 join public.workspaces w on w.id=u.workspace_id
 where p_user_id=(select auth.uid())
   and u.user_id=p_user_id
   and w.owner_id=p_user_id
   and w.workspace_type='personal'
   and u.quota_reset_at is null
   and u.period_start=date_trunc('month',now() at time zone 'UTC')::date;
$function$
