CREATE OR REPLACE FUNCTION public.can_upload()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_plan public.billing_plans%rowtype; v_used bigint;
begin
 if auth.uid() is null then return false; end if;
 if public.is_admin() then return true; end if;
 select * into v_plan from public.billing_plans where id=public.current_personal_plan(auth.uid());
 if v_plan.id is null then return false; end if;
 select upload_count into v_used from public.get_monthly_personal_usage(auth.uid());
 return v_plan.upload_limit is null or v_used<v_plan.upload_limit;
end; $function$
