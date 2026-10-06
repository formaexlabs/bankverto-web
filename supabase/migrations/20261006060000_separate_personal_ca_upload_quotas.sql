-- Keep Personal Free and CA Free upload allowances independent.
-- Personal usage must never include CA practice uploads, and CA usage is owned by the practice owner.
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
$function$;

CREATE OR REPLACE FUNCTION public.enforce_document_upload_quota()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_plan public.billing_plans%rowtype;
  v_used bigint;
  v_owner uuid;
  v_workspace_type text;
  v_period date;
begin
  new.created_at:=now();

  select owner_id,workspace_type
    into v_owner,v_workspace_type
  from public.workspaces
  where id=new.workspace_id;

  if v_owner is null then raise exception 'workspace_not_found'; end if;

  if auth.uid() is not null
     and (new.uploaded_by is distinct from auth.uid()
          or not public.is_workspace_member(new.workspace_id))
  then
    raise exception 'workspace_access_denied';
  end if;

  v_period:=date_trunc('month',now() at time zone 'UTC')::date;
  select * into v_plan
  from public.billing_plans
  where id=public.effective_workspace_plan(new.workspace_id);

  if v_plan.id is null then raise exception 'plan_unavailable'; end if;
  if v_plan.family is distinct from v_workspace_type then raise exception 'plan_workspace_mismatch'; end if;

  -- Serialize quota decisions across every free workspace owned by the same account,
  -- while retaining a workspace lock for paid per-workspace plans.
  perform pg_advisory_xact_lock(hashtextextended(v_owner::text||':'||v_plan.family,1));
  perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text,0));

  if v_plan.code='personal_free' then
    select count(*) into v_used
    from public.document_usage du
    join public.workspaces wu on wu.id=du.workspace_id
    join public.billing_plans bp on bp.id=public.effective_workspace_plan(wu.id)
    where du.quota_reset_at is null
      and du.period_start=v_period
      and du.user_id=new.uploaded_by
      and wu.owner_id=v_owner
      and wu.workspace_type='personal'
      and bp.code='personal_free';
  elsif v_plan.code='ca_free' then
    select count(*) into v_used
    from public.document_usage du
    join public.workspaces wu on wu.id=du.workspace_id
    join public.billing_plans bp on bp.id=public.effective_workspace_plan(wu.id)
    where du.quota_reset_at is null
      and du.period_start=v_period
      and wu.owner_id=v_owner
      and wu.workspace_type='ca'
      and bp.code='ca_free';
  else
    select count(*) into v_used
    from public.document_usage
    where quota_reset_at is null
      and period_start=v_period
      and workspace_id=new.workspace_id;
  end if;

  if not exists(select 1 from public.profiles where id=v_owner and role='admin')
     and v_plan.upload_limit is not null
     and v_used>=v_plan.upload_limit
  then
    raise exception 'monthly_upload_limit_reached';
  end if;

  insert into public.document_usage(document_id,workspace_id,user_id,period_start)
  values(new.id,new.workspace_id,new.uploaded_by,v_period);

  new.page_count:=null;
  return new;
end;
$function$;
