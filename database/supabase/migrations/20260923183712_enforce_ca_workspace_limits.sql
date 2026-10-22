create or replace function public.enforce_ca_workspace_limits(p_workspace_id uuid,p_add_client boolean default false,p_add_seat boolean default false)
returns void
language plpgsql security definer set search_path=public
as $$
declare v_plan public.billing_plans%rowtype; v_owner uuid; v_type text; v_clients bigint; v_seats bigint;
begin
 select w.owner_id,w.workspace_type into v_owner,v_type from public.workspaces w where w.id=p_workspace_id;
 if v_type is null then raise exception 'workspace_not_found'; end if;
 if v_type<>'ca' then raise exception 'ca_workspace_required'; end if;
 if auth.uid() is not null and auth.uid()<>v_owner and not public.is_workspace_member(p_workspace_id) and not public.is_admin() then raise exception 'workspace_access_denied'; end if;
 select p.* into v_plan from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
 where s.workspace_id=p_workspace_id and p.family='ca' and p.active=true and s.status='active'
 order by s.created_at desc limit 1;
 if v_plan.id is null then raise exception 'ca_subscription_required'; end if;
 if p_add_client and v_plan.client_limit is not null then
   select count(*) into v_clients from public.ca_clients where workspace_id=p_workspace_id and status<>'archived';
   if v_clients>=v_plan.client_limit then raise exception 'client_limit_reached'; end if;
 end if;
 if p_add_seat and v_plan.seat_limit is not null then
   select count(*) into v_seats from public.workspace_members where workspace_id=p_workspace_id;
   if v_seats>=v_plan.seat_limit then raise exception 'seat_limit_reached'; end if;
 end if;
end;
$$;
revoke all on function public.enforce_ca_workspace_limits(uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.enforce_ca_workspace_limits(uuid,boolean,boolean) to authenticated,service_role;
