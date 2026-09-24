create or replace function public.enforce_ca_workspace_limits(p_workspace_id uuid, p_add_client boolean default false, p_add_seat boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_plan public.billing_plans%rowtype;
  v_type text;
  v_clients bigint;
  v_seats bigint;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;

  select w.workspace_type into v_type
  from public.workspaces w
  where w.id=p_workspace_id;

  if v_type is null then raise exception 'workspace_not_found'; end if;
  if v_type<>'ca' then raise exception 'ca_workspace_required'; end if;

  if not public.is_admin() and not public.is_ca_workspace_manager(p_workspace_id) then
    raise exception 'workspace_access_denied';
  end if;

  select p.* into v_plan
  from public.subscriptions s
  join public.billing_plans p on p.id=s.plan_id
  where s.workspace_id=p_workspace_id
    and p.family='ca' and p.active=true
    and s.status in ('active','authenticated','pending')
  order by s.created_at desc limit 1;

  if v_plan.id is null then raise exception 'ca_subscription_required'; end if;

  if p_add_client and v_plan.client_limit is not null then
    select count(*) into v_clients from public.ca_clients
    where workspace_id=p_workspace_id and status<>'archived';
    if v_clients>=v_plan.client_limit then raise exception 'client_limit_reached'; end if;
  end if;

  if p_add_seat and v_plan.seat_limit is not null then
    select count(*) into v_seats from public.workspace_members
    where workspace_id=p_workspace_id;
    if v_plan.seat_limit is not null and v_seats>=v_plan.seat_limit then raise exception 'seat_limit_reached'; end if;
  end if;
end;
$function$;