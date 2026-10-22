-- LOCAL RECONSTRUCTION ONLY: production catalog snapshot, 2026-10-22.
-- These definitions/ACL changes are outside the recorded migration timeline.
-- Never deploy this file to a linked database.

CREATE OR REPLACE FUNCTION public.assign_ca_workspace_member_client(p_workspace_id uuid, p_user_id uuid, p_client_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_role public.app_role;
  v_owner uuid;
  v_client_name text;
begin
  if auth.uid() is null or not public.is_ca_workspace_manager(p_workspace_id) then
    raise exception 'workspace_manager_required' using errcode='42501';
  end if;

  if not public.has_plan_feature(auth.uid(),p_workspace_id,'client_assignment') then
    raise exception 'client_assignment_plan_required' using errcode='42501';
  end if;

  select owner_id into v_owner
  from public.workspaces
  where id=p_workspace_id and workspace_type='ca';

  if v_owner is null then
    raise exception 'ca_workspace_not_found' using errcode='P0002';
  end if;

  select role into v_role
  from public.workspace_members
  where workspace_id=p_workspace_id and user_id=p_user_id
  for update;

  if v_role is null then
    raise exception 'member_not_found' using errcode='P0002';
  end if;

  if p_user_id=v_owner or v_role='admin' then
    raise exception 'manager_assignment_denied' using errcode='42501';
  end if;

  if p_client_id is not null then
    select name into v_client_name
    from public.ca_clients
    where id=p_client_id
      and workspace_id=p_workspace_id
      and status='active';

    if v_client_name is null then
      raise exception 'client_not_found' using errcode='P0002';
    end if;
  end if;

  update public.workspace_members
  set client_id=p_client_id
  where workspace_id=p_workspace_id
    and user_id=p_user_id
    and role='user';

  if not found then
    raise exception 'member_not_assignable';
  end if;

  return jsonb_build_object(
    'user_id',p_user_id,
    'client_id',p_client_id,
    'client_name',v_client_name
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.can_access_ca_client(p_client_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(
    select 1
    from public.ca_clients c
    join public.workspaces w on w.id=c.workspace_id
    where c.id=p_client_id
      and w.workspace_type='ca'
      and (
        public.is_admin()
        or public.is_ca_workspace_manager(c.workspace_id)
        or (
          public.is_workspace_member(c.workspace_id)
          and exists(
            select 1 from public.workspace_members wm
            where wm.workspace_id=c.workspace_id
              and wm.user_id=(select auth.uid())
              and wm.client_id=c.id
          )
        )
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_access_ca_document(p_document_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists(
    select 1
    from public.documents d
    join public.workspaces w on w.id=d.workspace_id
    where d.id=p_document_id
      and w.workspace_type='ca'
      and (
        public.is_admin()
        or public.is_ca_workspace_manager(d.workspace_id)
        or (
          public.is_workspace_member(d.workspace_id)
          and exists(
            select 1
            from public.client_documents cd
            join public.workspace_members wm
              on wm.client_id=cd.client_id
             and wm.workspace_id=d.workspace_id
             and wm.user_id=(select auth.uid())
            where cd.document_id=d.id
          )
        )
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.enforce_personal_budget_entitlement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_active integer;
begin
  if auth.uid() is null then
    if auth.role()='service_role' then return new; end if;
    raise exception 'authentication_required';
  end if;

  if not public.has_plan_feature(auth.uid(),new.workspace_id,'basic_budgets') then
    raise exception 'budget_plan_required';
  end if;

  if new.category_id is not null and not exists(
    select 1 from public.categories c
    where c.id=new.category_id and (c.workspace_id is null or c.workspace_id=new.workspace_id)
  ) then
    raise exception 'category_workspace_mismatch';
  end if;

  if coalesce(new.active,true)
     and not public.has_plan_feature(auth.uid(),new.workspace_id,'advanced_budgeting') then
    select count(*) into v_active
    from public.personal_budgets b
    where b.workspace_id=new.workspace_id
      and b.active
      and (tg_op='INSERT' or b.id<>new.id);

    if v_active>=3 then
      raise exception 'basic_budget_limit_reached';
    end if;
  end if;

  new.updated_at=now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_ca_team_directory(p_workspace_id uuid)
 RETURNS TABLE(user_id uuid, email text, role app_role, client_id uuid, client_name text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select m.user_id,u.email,m.role,m.client_id,c.name,m.created_at
  from public.workspace_members m
  join auth.users u on u.id=m.user_id
  left join public.ca_clients c on c.id=m.client_id
  where m.workspace_id=p_workspace_id
    and exists(
      select 1 from public.workspaces w
      where w.id=p_workspace_id and w.workspace_type='ca'
    )
    and public.is_ca_workspace_manager(p_workspace_id)
    and public.has_plan_feature(auth.uid(),p_workspace_id,'team_roles')
  order by m.created_at,m.user_id;
$function$;

CREATE OR REPLACE FUNCTION public.has_plan_feature(p_user_id uuid, p_workspace_id uuid, p_feature_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_plan public.billing_plans%rowtype; v_base text; v_features jsonb;
begin
 if auth.uid() is null or p_user_id is distinct from auth.uid() or not public.is_workspace_member(p_workspace_id)
   or p_feature_key is null or length(p_feature_key)>100 then return false; end if;
 if public.is_admin() then return true; end if;
 select * into v_plan from public.billing_plans where id=public.effective_workspace_plan(p_workspace_id);
 if v_plan.id is null then return false; end if;
 v_features:=coalesce(v_plan.features,'[]'::jsonb);
 foreach v_base in array case when v_plan.family='personal'
   then array['personal_pro','personal_plus','personal_free']
   else array['ca_firm','ca_practice','ca_solo'] end loop
   if (v_base='personal_pro' and v_features ? 'all_pro') or
      (v_base='personal_plus' and v_features ? 'all_plus') or
      (v_base='personal_free' and v_features ? 'all_free') or
      (v_base='ca_firm' and v_features ? 'all_firm') or
      (v_base='ca_practice' and v_features ? 'all_practice') or
      (v_base='ca_solo' and v_features ? 'all_solo') then
     v_features:=v_features || coalesce((select features from public.billing_plans where code=v_base),'[]'::jsonb);
   end if;
 end loop;
 return v_features ? p_feature_key;
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.enforce_ca_seat_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_monthly_upload_limit() FROM PUBLIC, anon, authenticated;

-- Additional out-of-history catalog changes, captured by the same snapshot.
CREATE INDEX ca_document_requests_requested_by_idx ON public.ca_document_requests USING btree (requested_by);
CREATE INDEX processing_jobs_queue_claim_idx ON public.processing_jobs USING btree (status, created_at) WHERE (status = ANY (ARRAY['queued'::document_status, 'processing'::document_status]));
ALTER TRIGGER documents_enforce_upload_quota ON public.documents RENAME TO enforce_document_upload_quota;
GRANT SELECT ON public.processing_chunks TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_effective_personal_entitlements(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_effective_personal_entitlements(uuid) TO authenticated, service_role;


