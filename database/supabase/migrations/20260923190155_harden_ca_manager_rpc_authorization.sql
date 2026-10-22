
create or replace function public.enforce_ca_workspace_limits(p_workspace_id uuid, p_add_client boolean default false, p_add_seat boolean default false)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare
  v_plan public.billing_plans%rowtype;
  v_owner uuid;
  v_type text;
  v_clients bigint;
  v_seats bigint;
begin
  select w.owner_id,w.workspace_type into v_owner,v_type
  from public.workspaces w where w.id=p_workspace_id;
  if v_type is null then raise exception 'workspace_not_found'; end if;
  if v_type<>'ca' then raise exception 'ca_workspace_required'; end if;
  if auth.uid() is not null
     and not public.is_admin()
     and not public.is_ca_workspace_manager(p_workspace_id) then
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
    if v_seats>=v_plan.seat_limit then raise exception 'seat_limit_reached'; end if;
  end if;
end;
$$;

create or replace function public.assign_ca_document_client(p_document_id uuid, p_client_id uuid)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare v_workspace uuid;
begin
  select d.workspace_id into v_workspace from public.documents d where d.id=p_document_id;
  if v_workspace is null then raise exception 'document_not_found'; end if;
  if not exists (select 1 from public.workspaces w where w.id=v_workspace and w.workspace_type='ca') then
    raise exception 'ca_document_required';
  end if;
  if not public.is_ca_workspace_manager(v_workspace) then raise exception 'workspace_access_denied'; end if;
  if not exists (
    select 1 from public.ca_clients c
    where c.id=p_client_id and c.workspace_id=v_workspace and c.status='active'
  ) then raise exception 'client_not_found'; end if;
  insert into public.client_documents(document_id,client_id)
  values(p_document_id,p_client_id)
  on conflict (document_id,client_id) do nothing;
end;
$$;

create or replace function public.get_ca_team(p_workspace_id uuid)
returns table(user_id uuid, role public.app_role, client_id uuid, client_name text, created_at timestamptz)
language sql
security definer
set search_path=public
as $$
  select m.user_id,m.role,m.client_id,c.name,m.created_at
  from public.workspace_members m
  left join public.ca_clients c on c.id=m.client_id
  where m.workspace_id=p_workspace_id
    and exists (
      select 1 from public.workspaces w
      where w.id=p_workspace_id and w.workspace_type='ca'
    )
    and public.is_ca_workspace_manager(p_workspace_id);
$$;
