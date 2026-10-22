
-- Bankverto production billing policy:
-- All user-facing features are free. Keep the billing schema dormant/future-ready,
-- but do not let paid subscriptions/PAYG gate product functionality.
update public.billing_plans
set active = (code in ('personal_free','ca_free')),
    amount_inr_paise = case when code in ('personal_free','ca_free') then 0 else amount_inr_paise end,
    updated_at = now();

insert into public.billing_plans
  (family, code, name, description, billing_interval, amount_inr_paise,
   page_limit, upload_limit, seat_limit, client_limit, features, active, sort_order, badge)
values
  ('ca','ca_free','Free','All CA/workspace features are free. Standard upload quota applies per user.','monthly',0,
   100000,5,null,null,'["all_features"]'::jsonb,true,0,'Free')
on conflict (code) do update
set name=excluded.name,
    description=excluded.description,
    billing_interval=excluded.billing_interval,
    amount_inr_paise=0,
    page_limit=excluded.page_limit,
    upload_limit=excluded.upload_limit,
    seat_limit=excluded.seat_limit,
    client_limit=excluded.client_limit,
    features=excluded.features,
    active=true,
    sort_order=excluded.sort_order,
    badge=excluded.badge,
    updated_at=now();

update public.payg_packs set active=false;

create or replace function public.current_personal_plan(p_user_id uuid)
returns uuid
language sql
stable security definer
set search_path = public
as $function$
  select p.id
  from public.billing_plans p
  where p.code='personal_free'
    and p.family='personal'
    and p.active=true
    and p_user_id = auth.uid()
  limit 1;
$function$;

create or replace function public.get_effective_personal_entitlements(p_user_id uuid)
returns table(plan_id uuid, plan_code text, upload_limit integer, page_limit integer)
language sql
stable security definer
set search_path = public
as $function$
  select p.id,p.code,p.upload_limit,p.page_limit
  from public.billing_plans p
  where p_user_id = auth.uid()
    and p.code='personal_free'
    and p.family='personal'
    and p.active=true
  limit 1;
$function$;

create or replace function public.can_upload()
returns boolean
language plpgsql
stable security definer
set search_path = public
as $function$
declare
  v_workspace uuid;
  v_used integer;
begin
  if public.is_admin() then return true; end if;

  select w.id into v_workspace
  from public.workspaces w
  where w.owner_id=auth.uid() and w.workspace_type='personal'
  order by w.created_at
  limit 1;

  if v_workspace is null then return false; end if;

  select count(*) into v_used
  from public.documents d
  where d.workspace_id=v_workspace
    and d.created_at >= date_trunc('month',now());

  return v_used < 5;
end;
$function$;

create or replace function public.has_plan_feature(p_user_id uuid, p_workspace_id uuid, p_feature_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $function$
  select p_user_id = auth.uid()
    and p_feature_key is not null
    and length(trim(p_feature_key)) > 0;
$function$;

create or replace function public.enforce_ca_workspace_limits(
  p_workspace_id uuid, p_add_client boolean default false, p_add_seat boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_type text;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;

  select w.workspace_type into v_type
  from public.workspaces w where w.id=p_workspace_id;

  if v_type is null then raise exception 'workspace_not_found'; end if;
  if v_type<>'ca' then raise exception 'ca_workspace_required'; end if;
  if not public.is_admin() and not public.is_ca_workspace_manager(p_workspace_id)
    then raise exception 'workspace_access_denied'; end if;

  -- CA plans are intentionally non-blocking while Bankverto is free.
  return;
end;
$function$;

create or replace function public.enforce_ca_seat_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  wtype text;
  owner_id uuid;
begin
  select workspace_type,owner_id into wtype,owner_id
  from public.workspaces where id=new.workspace_id;

  if wtype<>'ca' then return new; end if;
  if new.user_id=owner_id then return new; end if;

  -- No paid-plan/seat gating while Bankverto is free.
  return new;
end
$function$;

create or replace function public.enforce_document_page_quota(p_document_id uuid, p_page_count integer)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_workspace uuid;
  v_owner uuid;
  v_type text;
  v_limit integer;
  v_used bigint;
begin
  if p_page_count is null or p_page_count < 1 then raise exception 'invalid_page_count'; end if;

  select d.workspace_id,w.owner_id,w.workspace_type
    into v_workspace,v_owner,v_type
  from public.documents d
  join public.workspaces w on w.id=d.workspace_id
  where d.id=p_document_id;

  if v_workspace is null then raise exception 'document_not_found'; end if;
  if public.is_admin() then return; end if;

  if v_type='personal' then
    v_limit := 500;
  elsif v_type='ca' then
    v_limit := 100000;
  else
    raise exception 'unsupported_workspace_type';
  end if;

  select coalesce(sum(d.page_count),0) into v_used
  from public.documents d
  where d.workspace_id=v_workspace
    and d.created_at>=date_trunc('month',now())
    and d.page_count is not null
    and d.id<>p_document_id;

  if v_used+p_page_count>v_limit then
    raise exception 'monthly_page_limit_reached';
  end if;
end;
$function$;

create or replace function public.get_ca_workspace_usage(p_workspace_id uuid)
returns table(
  workspace_id uuid, plan_code text, plan_name text, page_limit integer,
  pages_used bigint, payg_balance bigint, seat_limit integer, seats_used bigint,
  client_limit integer, clients_used bigint, subscription_status text,
  current_period_start timestamptz, current_period_end timestamptz,
  cancel_at_period_end boolean
)
language plpgsql
security definer
set search_path = public
as $function$
begin
  if not (public.is_workspace_member(p_workspace_id) or public.is_admin()) then
    raise exception 'workspace_access_denied';
  end if;
  if not exists (
    select 1 from public.workspaces w
    where w.id=p_workspace_id and w.workspace_type='ca'
  ) then
    raise exception 'ca_workspace_required';
  end if;

  return query
  select
    p_workspace_id,
    'ca_free'::text,
    'Free'::text,
    100000::integer,
    coalesce((
      select sum(coalesce(d.page_count,0))
      from public.documents d
      where d.workspace_id=p_workspace_id
        and d.created_at>=date_trunc('month',now())
    ),0)::bigint,
    0::bigint,
    null::integer,
    (select count(*) from public.workspace_members wm where wm.workspace_id=p_workspace_id)::bigint,
    null::integer,
    (select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status='active')::bigint,
    'active'::text,
    null::timestamptz,
    null::timestamptz,
    false;
end;
$function$;
