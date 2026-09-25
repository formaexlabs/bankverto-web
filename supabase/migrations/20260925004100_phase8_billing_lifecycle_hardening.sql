-- Keep CA usage/entitlements accurate through period-end cancellation.
create or replace function public.get_ca_workspace_usage(p_workspace_id uuid)
returns table(workspace_id uuid, plan_code text, plan_name text, page_limit integer, pages_used bigint, payg_balance bigint, seat_limit integer, seats_used bigint, client_limit integer, clients_used bigint, subscription_status text, current_period_start timestamptz, current_period_end timestamptz, cancel_at_period_end boolean)
language plpgsql stable security definer set search_path=public
as $function$
begin
 if not(public.is_workspace_member(p_workspace_id) or public.is_admin()) then raise exception 'workspace_access_denied'; end if;
 if not exists(select 1 from public.workspaces w where w.id=p_workspace_id and w.workspace_type='ca') then raise exception 'ca_workspace_required'; end if;
 return query
 with active_sub as (
  select s.*,bp.code,bp.name,bp.page_limit,bp.seat_limit,bp.client_limit
  from public.subscriptions s
  join public.billing_plans bp on bp.id=s.plan_id
  where s.workspace_id=p_workspace_id and bp.family='ca' and bp.active=true
    and s.status in ('active','authenticated')
    and (s.current_period_end is null or s.current_period_end>now())
  order by s.created_at desc limit 1
 )
 select p_workspace_id,a.code,a.name,a.page_limit,
  coalesce((select sum(coalesce(d.page_count,0)) from public.documents d where d.workspace_id=p_workspace_id and d.created_at>=date_trunc('month',now())),0)::bigint,
  coalesce((select sum(l.pages_delta) from public.payg_credit_ledger l where l.workspace_id=p_workspace_id and (l.expires_at is null or l.expires_at>now())),0)::bigint,
  a.seat_limit,(select count(*) from public.workspace_members wm where wm.workspace_id=p_workspace_id)::bigint,
  a.client_limit,(select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status='active')::bigint,
  a.status,a.current_period_start,a.current_period_end,a.cancel_at_period_end
 from active_sub a;
 if not found then
  return query select p_workspace_id,'ca_free'::text,'Free'::text,100000::integer,
   coalesce((select sum(coalesce(d.page_count,0)) from public.documents d where d.workspace_id=p_workspace_id and d.created_at>=date_trunc('month',now())),0)::bigint,
   coalesce((select sum(l.pages_delta) from public.payg_credit_ledger l where l.workspace_id=p_workspace_id and (l.expires_at is null or l.expires_at>now())),0)::bigint,
   null::integer,(select count(*) from public.workspace_members wm where wm.workspace_id=p_workspace_id)::bigint,
   null::integer,(select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status='active')::bigint,
   'active'::text,null::timestamptz,null::timestamptz,false;
 end if;
end;
$function$;