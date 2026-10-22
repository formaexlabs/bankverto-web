
create or replace function public.enforce_document_page_quota(p_document_id uuid, p_page_count integer)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare
  v_workspace uuid; v_owner uuid; v_type text; v_limit integer; v_used bigint; v_plan uuid; v_overage bigint; v_available bigint;
begin
  if p_page_count is null or p_page_count < 1 then raise exception 'invalid_page_count'; end if;
  select d.workspace_id,w.owner_id,w.workspace_type into v_workspace,v_owner,v_type
  from public.documents d join public.workspaces w on w.id=d.workspace_id where d.id=p_document_id;
  if v_workspace is null then raise exception 'document_not_found'; end if;
  if public.is_admin() then return; end if;

  if v_type='personal' then
    select coalesce(public.current_personal_plan(v_owner),(select id from public.billing_plans where code='personal_free' and family='personal' and active=true limit 1)) into v_plan;
    select page_limit into v_limit from public.billing_plans where id=v_plan;
    select coalesce(sum(d.page_count),0) into v_used from public.documents d
    where d.workspace_id=v_workspace and d.created_at>=date_trunc('month',now()) and d.page_count is not null and d.id<>p_document_id;
    if v_limit is null or v_used+p_page_count>v_limit then raise exception 'monthly_page_limit_reached'; end if;
    return;
  end if;

  if v_type='ca' then
    perform 1 from public.workspaces where id=v_workspace for update;
    select s.plan_id into v_plan from public.subscriptions s join public.billing_plans p on p.id=s.plan_id
    where s.workspace_id=v_workspace and p.family='ca' and p.active=true and s.status='active'
    order by s.created_at desc limit 1;
    if v_plan is null then raise exception 'ca_subscription_required'; end if;
    select page_limit into v_limit from public.billing_plans where id=v_plan;
    select coalesce(sum(d.page_count),0) into v_used from public.documents d
    where d.workspace_id=v_workspace and d.created_at>=date_trunc('month',now()) and d.page_count is not null and d.id<>p_document_id;
    if v_limit is null or v_used+p_page_count<=v_limit then return; end if;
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

create or replace function public.finalize_document_processing(
  p_document_id uuid,
  p_workspace_id uuid,
  p_page_count integer,
  p_rows jsonb
)
returns integer
language plpgsql
security definer
set search_path=public
as $$
declare
  inserted_count integer;
begin
  if p_page_count is null or p_page_count < 1 then raise exception 'invalid_page_count'; end if;
  if not exists(select 1 from public.documents where id=p_document_id and workspace_id=p_workspace_id) then
    raise exception 'document_not_found';
  end if;

  perform public.enforce_document_page_quota(p_document_id,p_page_count);

  delete from public.transactions
  where document_id=p_document_id and workspace_id=p_workspace_id;

  insert into public.transactions (
    document_id,workspace_id,transaction_date,merchant_raw,merchant_name,description,
    amount,currency,direction,category_id,confidence,source_page,source_row,review_required
  )
  select
    p_document_id,p_workspace_id,(x->>'transaction_date')::date,x->>'merchant_raw',
    x->>'merchant_name',x->>'description',(x->>'amount')::numeric,
    coalesce(x->>'currency','INR'),
    case when x->>'direction'='credit' then 'credit' else 'debit' end,
    nullif(x->>'category_id','')::uuid,(x->>'confidence')::numeric,
    nullif(x->>'source_page','')::integer,nullif(x->>'source_row','')::integer,
    coalesce((x->>'review_required')::boolean,false)
  from jsonb_array_elements(p_rows) x;

  get diagnostics inserted_count=row_count;

  update public.documents
  set page_count=p_page_count
  where id=p_document_id and workspace_id=p_workspace_id;

  return inserted_count;
end;
$$;

revoke execute on function public.finalize_document_processing(uuid,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.finalize_document_processing(uuid,uuid,integer,jsonb) to service_role;
