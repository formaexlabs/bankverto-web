create or replace function public.get_user_ca_workspaces()
returns table(workspace_id uuid, workspace_name text, role app_role, client_id uuid, client_name text)
language sql
security definer
set search_path=public
as $$
  select w.id,w.name,wm.role,wm.client_id,c.name
  from public.workspace_members wm
  join public.workspaces w on w.id=wm.workspace_id
  left join public.ca_clients c on c.id=wm.client_id
  where wm.user_id=auth.uid() and w.workspace_type='ca'
  order by w.created_at asc;
$$;

revoke all on function public.get_user_ca_workspaces() from public,anon;
grant execute on function public.get_user_ca_workspaces() to authenticated,service_role;

create or replace function public.get_ca_workspace_usage(p_workspace_id uuid)
returns table(
  workspace_id uuid,
  plan_code text,
  plan_name text,
  page_limit integer,
  pages_used bigint,
  payg_balance bigint,
  seat_limit integer,
  seats_used bigint,
  client_limit integer,
  clients_used bigint,
  subscription_status text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean
)
language plpgsql
security definer
set search_path=public
as $$
begin
  if not (public.is_workspace_member(p_workspace_id) or public.is_admin()) then
    raise exception 'workspace_access_denied';
  end if;
  if not exists (select 1 from public.workspaces w where w.id=p_workspace_id and w.workspace_type='ca') then
    raise exception 'ca_workspace_required';
  end if;
  return query
  with active_sub as (
    select s.*,bp.code,bp.name,bp.page_limit,bp.seat_limit,bp.client_limit
    from public.subscriptions s
    join public.billing_plans bp on bp.id=s.plan_id
    where s.workspace_id=p_workspace_id
      and bp.family='ca'
      and s.status in ('active','authenticated','pending')
    order by s.created_at desc
    limit 1
  )
  select
    p_workspace_id,
    a.code,a.name,a.page_limit,
    coalesce((select sum(coalesce(d.page_count,0)) from public.documents d where d.workspace_id=p_workspace_id and d.created_at >= date_trunc('month',now())),0)::bigint,
    coalesce((select sum(l.pages_delta) from public.payg_credit_ledger l where l.workspace_id=p_workspace_id and (l.expires_at is null or l.expires_at > now())),0)::bigint,
    a.seat_limit,
    (select count(*) from public.workspace_members wm where wm.workspace_id=p_workspace_id)::bigint,
    a.client_limit,
    (select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status='active')::bigint,
    a.status,a.current_period_start,a.current_period_end,a.cancel_at_period_end
  from active_sub a;
  if not found then
    return query select p_workspace_id,null::text,null::text,null::integer,0::bigint,
      coalesce((select sum(l.pages_delta) from public.payg_credit_ledger l where l.workspace_id=p_workspace_id and (l.expires_at is null or l.expires_at > now())),0)::bigint,
      null::integer,
      (select count(*) from public.workspace_members wm where wm.workspace_id=p_workspace_id)::bigint,
      null::integer,
      (select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status='active')::bigint,
      'inactive'::text,null::timestamptz,null::timestamptz,false;
  end if;
end;
$$;

revoke all on function public.get_ca_workspace_usage(uuid) from public,anon;
grant execute on function public.get_ca_workspace_usage(uuid) to authenticated,service_role;

create or replace function public.assign_ca_document_client(p_document_id uuid,p_client_id uuid)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare v_workspace uuid;
begin
  select d.workspace_id into v_workspace from public.documents d where d.id=p_document_id;
  if v_workspace is null then raise exception 'document_not_found'; end if;
  if not exists (
    select 1 from public.workspaces w
    where w.id=v_workspace and w.workspace_type='ca'
  ) then raise exception 'ca_document_required'; end if;
  if not (public.is_workspace_member(v_workspace) or public.is_admin()) then raise exception 'workspace_access_denied'; end if;
  if not exists (select 1 from public.ca_clients c where c.id=p_client_id and c.workspace_id=v_workspace and c.status='active') then
    raise exception 'client_not_found';
  end if;
  insert into public.client_documents(document_id,client_id)
  values(p_document_id,p_client_id)
  on conflict (document_id,client_id) do nothing;
end;
$$;

revoke all on function public.assign_ca_document_client(uuid,uuid) from public,anon;
grant execute on function public.assign_ca_document_client(uuid,uuid) to authenticated,service_role;

drop policy if exists payg_ledger_workspace_select on public.payg_credit_ledger;
create policy payg_ledger_workspace_select on public.payg_credit_ledger
for select using (
  (user_id=auth.uid())
  or is_admin()
  or (workspace_id is not null and is_workspace_member(workspace_id))
);

drop policy if exists subscriptions_workspace_select on public.subscriptions;
create policy subscriptions_workspace_select on public.subscriptions
for select using (
  (user_id=auth.uid())
  or is_admin()
  or (workspace_id is not null and is_workspace_member(workspace_id))
);
