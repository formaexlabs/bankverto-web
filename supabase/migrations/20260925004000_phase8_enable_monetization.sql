-- Enable Bankverto monetization while preserving the free tier.
update public.billing_plans
set active = case when code in (
  'personal_free','personal_plus','personal_pro','personal_plus_annual','personal_pro_annual',
  'ca_free','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'
) then true else false end, updated_at=now();

update public.payg_packs set active=true;

create or replace function public.current_personal_plan(p_user_id uuid)
returns uuid language sql stable security definer set search_path=public as $$
  select coalesce(
    (select p.id from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
     where s.user_id=p_user_id and p.family='personal' and p.active=true and s.status='active'
       and (s.current_period_end is null or s.current_period_end>now())
     order by s.created_at desc limit 1),
    (select p.id from public.billing_plans p where p.code='personal_free' and p.active=true limit 1)
  );
$$;

drop function if exists public.get_effective_personal_entitlements(uuid);
create function public.get_effective_personal_entitlements(p_user_id uuid)
returns table(plan_id uuid,plan_code text,upload_limit integer,page_limit integer,features jsonb)
language sql stable security definer set search_path=public as $$
  select p.id,p.code,p.upload_limit,p.page_limit,p.features
  from public.billing_plans p where p.id=public.current_personal_plan(p_user_id) and p.active=true limit 1;
$$;

create or replace function public.can_upload()
returns boolean language plpgsql stable security definer set search_path=public as $$
declare v_workspace uuid; v_used integer; v_limit integer;
begin
  if public.is_admin() then return true; end if;
  select w.id into v_workspace from public.workspaces w where w.owner_id=auth.uid()
    and w.workspace_type='personal' order by w.created_at limit 1;
  if v_workspace is null then return false; end if;
  select coalesce(p.upload_limit,5) into v_limit from public.billing_plans p
    where p.id=public.current_personal_plan(auth.uid());
  select count(*) into v_used from public.documents d where d.workspace_id=v_workspace
    and d.created_at>=date_trunc('month',now());
  return v_used<v_limit;
end;
$$;

create or replace function public.has_plan_feature(p_user_id uuid,p_workspace_id uuid,p_feature_key text)
returns boolean language plpgsql stable security definer set search_path=public as $$
declare v_features jsonb; v_workspace_type text;
begin
  if auth.uid() is null or p_user_id<>auth.uid() or p_feature_key is null then return false; end if;
  if public.is_admin() then return true; end if;
  if p_workspace_id is not null then
    select w.workspace_type into v_workspace_type from public.workspaces w where w.id=p_workspace_id;
  end if;
  if v_workspace_type='ca' then
    select p.features into v_features from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
    where s.workspace_id=p_workspace_id and p.family='ca' and p.active=true and s.status='active'
      and (s.current_period_end is null or s.current_period_end>now())
    order by s.created_at desc limit 1;
    if v_features is null then select features into v_features from public.billing_plans
      where code='ca_free' and active=true limit 1; end if;
  else
    select features into v_features from public.billing_plans p where p.id=public.current_personal_plan(p_user_id);
  end if;
  return v_features ? p_feature_key or v_features ? 'all_features' or v_features ? 'all_free'
    or v_features ? 'all_plus' or v_features ? 'all_solo' or v_features ? 'all_practice';
end;
$$;

create or replace function public.enforce_document_upload_quota()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_owner uuid; v_workspace_type text; v_limit integer; v_used integer;
begin
  select w.owner_id,w.workspace_type into v_owner,v_workspace_type from public.workspaces w where w.id=new.workspace_id;
  if v_owner is null then raise exception 'workspace_not_found'; end if;
  if public.is_admin() then return new; end if;
  if v_workspace_type<>'personal' then return new; end if;
  select coalesce(p.upload_limit,5) into v_limit from public.billing_plans p where p.id=public.current_personal_plan(v_owner);
  select count(*) into v_used from public.documents d where d.workspace_id=new.workspace_id
    and d.created_at>=date_trunc('month',now());
  if v_used>=v_limit then raise exception 'monthly_upload_limit_reached'; end if;
  return new;
end;
$$;

drop trigger if exists enforce_monthly_upload_limit on public.documents;

create or replace function public.enforce_document_page_quota(p_document_id uuid,p_page_count integer)
returns void language plpgsql security definer set search_path=public as $$
declare v_workspace uuid; v_owner uuid; v_type text; v_limit integer; v_used bigint; v_plan uuid; v_overage bigint; v_available bigint;
begin
  if p_page_count is null or p_page_count<1 then raise exception 'invalid_page_count'; end if;
  select d.workspace_id,w.owner_id,w.workspace_type into v_workspace,v_owner,v_type
    from public.documents d join public.workspaces w on w.id=d.workspace_id where d.id=p_document_id;
  if v_workspace is null then raise exception 'document_not_found'; end if;
  if public.is_admin() then return; end if;
  if v_type='personal' then
    select page_limit into v_limit from public.billing_plans where id=public.current_personal_plan(v_owner);
    select coalesce(sum(d.page_count),0) into v_used from public.documents d where d.workspace_id=v_workspace
      and d.created_at>=date_trunc('month',now()) and d.page_count is not null and d.id<>p_document_id;
    if v_used+p_page_count>coalesce(v_limit,500) then raise exception 'monthly_page_limit_reached'; end if;
    return;
  end if;
  if v_type='ca' then
    perform 1 from public.workspaces where id=v_workspace for update;
    select s.plan_id into v_plan from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
      where s.workspace_id=v_workspace and p.family='ca' and p.active=true and s.status='active'
        and (s.current_period_end is null or s.current_period_end>now()) order by s.created_at desc limit 1;
    if v_plan is null then select id into v_plan from public.billing_plans where code='ca_free' and active=true limit 1; end if;
    select page_limit into v_limit from public.billing_plans where id=v_plan;
    select coalesce(sum(d.page_count),0) into v_used from public.documents d where d.workspace_id=v_workspace
      and d.created_at>=date_trunc('month',now()) and d.page_count is not null and d.id<>p_document_id;
    if v_used+p_page_count<=coalesce(v_limit,100000) then return; end if;
    v_overage:=v_used+p_page_count-v_limit;
    select coalesce(sum(l.pages_delta),0) into v_available from public.payg_credit_ledger l
      where l.workspace_id=v_workspace and (l.expires_at is null or l.expires_at>now());
    if v_available<v_overage then raise exception 'ca_page_quota_reached'; end if;
    insert into public.payg_credit_ledger(user_id,workspace_id,pages_delta,reason)
      values(v_owner,v_workspace,-v_overage,'processing_usage');
    return;
  end if;
  raise exception 'unsupported_workspace_type';
end;
$$;