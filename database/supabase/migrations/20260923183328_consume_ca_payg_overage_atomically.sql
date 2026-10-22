create or replace function public.enforce_document_page_quota(p_document_id uuid,p_page_count integer)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare
  v_workspace uuid;
  v_owner uuid;
  v_type text;
  v_limit integer;
  v_used bigint;
  v_plan uuid;
  v_overage bigint;
  v_available bigint;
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
    select coalesce(public.current_personal_plan(v_owner),
      (select id from public.billing_plans where code='personal_free' and family='personal' and active=true limit 1))
      into v_plan;
    select page_limit into v_limit from public.billing_plans where id=v_plan;
    select coalesce(sum(d.page_count),0) into v_used
    from public.documents d
    where d.workspace_id=v_workspace
      and d.created_at >= date_trunc('month',now())
      and d.page_count is not null
      and d.id<>p_document_id;
    if v_limit is null or v_used+p_page_count>v_limit then
      raise exception 'monthly_page_limit_reached';
    end if;
    return;
  end if;

  if v_type='ca' then
    select s.plan_id into v_plan
    from public.subscriptions s
    join public.billing_plans p on p.id=s.plan_id
    where s.workspace_id=v_workspace and p.family='ca' and p.active=true and s.status='active'
    order by s.created_at desc limit 1;

    if v_plan is null then
      raise exception 'ca_subscription_required';
    end if;

    select page_limit into v_limit from public.billing_plans where id=v_plan;
    select coalesce(sum(d.page_count),0) into v_used
    from public.documents d
    where d.workspace_id=v_workspace
      and d.created_at >= date_trunc('month',now())
      and d.page_count is not null
      and d.id<>p_document_id;

    if v_limit is null then return; end if;
    if v_used+p_page_count<=v_limit then return; end if;

    v_overage := v_used+p_page_count-v_limit;
    select coalesce(sum(l.pages_delta),0) into v_available
    from public.payg_credit_ledger l
    where l.workspace_id=v_workspace
      and (l.expires_at is null or l.expires_at>now());

    if v_available < v_overage then
      raise exception 'ca_page_quota_reached';
    end if;

    insert into public.payg_credit_ledger(user_id,workspace_id,pages_delta,reason)
    values(v_owner,v_workspace,-v_overage,'processing_usage');
    return;
  end if;

  raise exception 'unsupported_workspace_type';
end;
$$;
revoke all on function public.enforce_document_page_quota(uuid,integer) from public,anon,authenticated;
grant execute on function public.enforce_document_page_quota(uuid,integer) to service_role;
