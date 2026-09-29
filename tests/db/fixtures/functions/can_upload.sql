CREATE OR REPLACE FUNCTION public.can_upload()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare v_workspace uuid;v_used integer;v_limit integer; begin if public.is_admin() then return true; end if; select w.id into v_workspace from public.workspaces w where w.owner_id=auth.uid() and w.workspace_type='personal' order by w.created_at limit 1; if v_workspace is null then return false; end if; select coalesce(p.upload_limit,5) into v_limit from public.billing_plans p where p.id=public.current_personal_plan(auth.uid()); select count(*) into v_used from public.documents d where d.workspace_id=v_workspace and d.created_at>=date_trunc('month',now()); return v_used<v_limit; end; $function$
