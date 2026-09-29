-- CA billing/usage is a manager surface. Keep the RPC boundary aligned with
-- the manager-only API route so portal members cannot bypass it through PostgREST.
create or replace function public.get_ca_workspace_usage(p_workspace_id uuid)
returns table(
 workspace_id uuid,plan_code text,plan_name text,page_limit integer,pages_used bigint,payg_balance bigint,
 seat_limit integer,seats_used bigint,client_limit integer,clients_used bigint,subscription_status text,
 current_period_start timestamptz,current_period_end timestamptz,cancel_at_period_end boolean
)
language plpgsql stable security definer set search_path=public as $$
begin
 if not public.is_ca_workspace_manager(p_workspace_id) then raise exception 'workspace_manager_required'; end if;
 if not exists(select 1 from public.workspaces where id=p_workspace_id and workspace_type='ca') then raise exception 'ca_workspace_required'; end if;
 return query
 select p_workspace_id,p.code,p.name,p.page_limit,
  (select coalesce(sum(u.pages),0)::bigint from public.document_usage u where u.workspace_id=p_workspace_id and u.period_start=date_trunc('month',now() at time zone 'UTC')::date),
  (select coalesce(sum(l.pages_delta),0)::bigint from public.payg_credit_ledger l where l.workspace_id=p_workspace_id and (l.expires_at is null or l.expires_at>now())),
  p.seat_limit,(select count(*) from public.workspace_members m where m.workspace_id=p_workspace_id and m.client_id is null),
  p.client_limit,(select count(*) from public.ca_clients c where c.workspace_id=p_workspace_id and c.status<>'archived'),
  coalesce(s.status,'free'),s.current_period_start,s.current_period_end,coalesce(s.cancel_at_period_end,false)
 from public.billing_plans p
 left join lateral(
  select * from public.subscriptions s
  where s.workspace_id=p_workspace_id and s.plan_id=p.id and s.status='active' and s.current_period_end>now()
  order by s.created_at desc limit 1
 ) s on true
 where p.id=public.effective_workspace_plan(p_workspace_id);
end; $$;
revoke all on function public.get_ca_workspace_usage(uuid) from public,anon;
grant execute on function public.get_ca_workspace_usage(uuid) to authenticated;

-- Superseded by get_ca_team_directory(), which adds a usable identity and the
-- same manager authorization. Remove the obsolete direct API surface.
revoke all on function public.get_ca_team(uuid) from public,anon,authenticated;
grant execute on function public.get_ca_team(uuid) to service_role;
