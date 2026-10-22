
alter table public.documents add column if not exists page_count integer;
alter table public.documents add constraint documents_page_count_nonnegative check (page_count is null or page_count >= 0);

create index if not exists documents_workspace_created_idx on public.documents(workspace_id, created_at);

create or replace function public.enforce_document_upload_quota()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_owner uuid;
  v_workspace_type text;
  v_limit integer;
  v_used integer;
begin
  select w.owner_id, w.workspace_type
    into v_owner, v_workspace_type
  from public.workspaces w
  where w.id = new.workspace_id;

  if v_owner is null then
    raise exception 'workspace_not_found';
  end if;

  if public.is_admin() or v_owner = auth.uid() and public.is_admin() then
    return new;
  end if;

  if v_workspace_type <> 'personal' then
    return new;
  end if;

  select coalesce(p.upload_limit, 0)
    into v_limit
  from public.billing_plans p
  where p.id = coalesce(
    public.current_personal_plan(v_owner),
    (select id from public.billing_plans
     where code='personal_free' and family='personal' and active=true
     limit 1)
  );

  if v_limit is null or v_limit <= 0 then
    raise exception 'personal_uploads_not_available';
  end if;

  select count(*)
    into v_used
  from public.documents d
  where d.workspace_id = new.workspace_id
    and d.created_at >= date_trunc('month', now());

  if v_used >= v_limit then
    raise exception 'monthly_upload_limit_reached';
  end if;

  return new;
end;
$$;

drop trigger if exists documents_enforce_upload_quota on public.documents;
create trigger documents_enforce_upload_quota
before insert on public.documents
for each row execute function public.enforce_document_upload_quota();

create or replace function public.enforce_document_page_quota(
  p_document_id uuid,
  p_page_count integer
)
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
  v_allow_payg boolean := false;
begin
  if p_page_count is null or p_page_count < 1 then
    raise exception 'invalid_page_count';
  end if;

  select d.workspace_id, w.owner_id, w.workspace_type
    into v_workspace, v_owner, v_type
  from public.documents d
  join public.workspaces w on w.id=d.workspace_id
  where d.id=p_document_id;

  if v_workspace is null then raise exception 'document_not_found'; end if;
  if public.is_admin() then return; end if;

  if v_type='personal' then
    select coalesce(public.current_personal_plan(v_owner),
      (select id from public.billing_plans where code='personal_free' and family='personal' and active=true limit 1))
      into v_plan;

    select p.page_limit into v_limit
    from public.billing_plans p where p.id=v_plan;

    select coalesce(sum(d.page_count),0) into v_used
    from public.documents d
    where d.workspace_id=v_workspace
      and d.created_at >= date_trunc('month',now())
      and d.page_count is not null
      and d.id <> p_document_id;

    if v_limit is null or v_used + p_page_count > v_limit then
      raise exception 'monthly_page_limit_reached';
    end if;
    return;
  end if;

  if v_type='ca' then
    select s.plan_id into v_plan
    from public.subscriptions s
    join public.billing_plans p on p.id=s.plan_id
    where s.workspace_id=v_workspace
      and p.family='ca'
      and p.active=true
      and s.status='active'
    order by s.created_at desc
    limit 1;

    select p.page_limit into v_limit from public.billing_plans p where p.id=v_plan;

    select coalesce(sum(d.page_count),0) into v_used
    from public.documents d
    where d.workspace_id=v_workspace
      and d.created_at >= date_trunc('month',now())
      and d.page_count is not null
      and d.id <> p_document_id;

    if v_limit is not null and v_used + p_page_count <= v_limit then
      return;
    end if;

    if exists (
      select 1
      from public.payg_credit_ledger l
      where l.workspace_id=v_workspace
        and l.remaining_pages >= p_page_count
    ) then
      return;
    end if;

    raise exception 'ca_page_quota_reached';
  end if;

  raise exception 'unsupported_workspace_type';
end;
$$;

revoke all on function public.enforce_document_page_quota(uuid, integer) from public;
grant execute on function public.enforce_document_page_quota(uuid, integer) to service_role;

create or replace function public.can_upload()
returns boolean
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  v_workspace uuid;
  v_limit integer;
  v_used integer;
begin
  if public.is_admin() then return true; end if;

  select w.id into v_workspace
  from public.workspaces w
  where w.owner_id=auth.uid() and w.workspace_type='personal'
  order by w.created_at
  limit 1;

  if v_workspace is null then return false; end if;

  select coalesce(p.upload_limit,0)
    into v_limit
  from public.billing_plans p
  where p.id=coalesce(
    public.current_personal_plan(auth.uid()),
    (select id from public.billing_plans where code='personal_free' and family='personal' and active=true limit 1)
  );

  select count(*) into v_used
  from public.documents d
  where d.workspace_id=v_workspace
    and d.created_at >= date_trunc('month',now());

  return v_limit > v_used;
end;
$$;

grant execute on function public.can_upload() to authenticated;

create or replace function public.get_effective_personal_entitlements(p_user_id uuid)
returns table(plan_id uuid,plan_code text,upload_limit integer,page_limit integer)
language sql stable security definer set search_path=public
as $$
 select p.id,p.code,p.upload_limit,p.page_limit
 from public.billing_plans p
 left join public.subscriptions s
   on s.plan_id=p.id and s.user_id=p_user_id and s.status='active'
 where p.family='personal'
   and p.active=true
   and (
     p.code='personal_free' and not exists (
       select 1 from public.subscriptions sx
       join public.billing_plans px on px.id=sx.plan_id
       where sx.user_id=p_user_id and px.family='personal' and sx.status='active'
     )
     or s.id is not null
   )
 order by case when s.id is not null then 0 else 1 end, p.created_at
 limit 1;
$$;

create or replace function public.get_monthly_personal_usage(p_user_id uuid)
returns table(upload_count bigint,page_count bigint)
language sql stable security definer set search_path=public
as $$
 select count(distinct d.id),
        coalesce(sum(d.page_count),0)
 from public.documents d
 join public.workspaces w on w.id=d.workspace_id
 where w.owner_id=p_user_id
   and w.workspace_type='personal'
   and d.created_at >= date_trunc('month',now());
$$;

delete from public.plan_feature_entitlements;

insert into public.plan_feature_entitlements(plan_id,feature_key)
select p.id, f.feature_key
from public.billing_plans p
join lateral (
  select unnest(
    case p.code
      when 'personal_free' then array[
        'statement_uploads','csv_uploads','jpg_uploads','png_uploads','password_protected_pdf',
        'global_bank_support','global_currency_support','ocr','transaction_extraction','transaction_cleaning',
        'merchant_naming','categorization','payment_rail_intelligence','transfer_detection','refund_detection',
        'fee_detection','recurring_detection','subscription_detection','duplicate_detection',
        'basic_dashboard','basic_spending_analytics','basic_budgets','csv_export','xlsx_export','basic_money_assistant'
      ]
      when 'personal_plus' then array[
        'statement_uploads','csv_uploads','jpg_uploads','png_uploads','password_protected_pdf','global_bank_support',
        'global_currency_support','ocr','transaction_extraction','transaction_cleaning','merchant_naming','categorization',
        'payment_rail_intelligence','transfer_detection','refund_detection','fee_detection','recurring_detection',
        'subscription_detection','duplicate_detection','basic_dashboard','basic_spending_analytics','basic_budgets',
        'csv_export','xlsx_export','basic_money_assistant','advanced_financial_analytics','advanced_budgeting',
        'multiple_financial_accounts','subscription_calendar','subscription_price_change_detection','annualized_spending',
        'historical_comparisons','advanced_money_assistant','priority_processing'
      ]
      when 'personal_pro' then array[
        'statement_uploads','csv_uploads','jpg_uploads','png_uploads','password_protected_pdf','global_bank_support',
        'global_currency_support','ocr','transaction_extraction','transaction_cleaning','merchant_naming','categorization',
        'payment_rail_intelligence','transfer_detection','refund_detection','fee_detection','recurring_detection',
        'subscription_detection','duplicate_detection','basic_dashboard','basic_spending_analytics','basic_budgets',
        'csv_export','xlsx_export','basic_money_assistant','advanced_financial_analytics','advanced_budgeting',
        'multiple_financial_accounts','subscription_calendar','subscription_price_change_detection','annualized_spending',
        'historical_comparisons','advanced_money_assistant','priority_processing','advanced_cash_flow','advanced_financial_rules',
        'advanced_reports','scheduled_exports','full_json_exports','api_access','long_range_money_assistant','higher_processing_priority'
      ]
      else array[
        'statement_uploads','bulk_statement_processing','batch_processing','global_bank_support','global_currency_support',
        'ocr','transaction_extraction','transaction_cleaning','merchant_naming','categorization','payment_rail_intelligence',
        'transfer_detection','refund_detection','fee_detection','subscription_detection','duplicate_detection','reconciliation',
        'review_queues','custom_rules','ledger_mapping','tally_compatible_exports','csv_export','xlsx_export','json_export',
        'audit_trail','transaction_provenance'
      ]
    end
  ) feature_key
) f on true
where p.active=true;

create or replace function public.has_plan_feature(p_user_id uuid, p_workspace_id uuid, p_feature_key text)
returns boolean
language sql stable security definer set search_path=public
as $$
 select exists(
   select 1
   from public.subscriptions s
   join public.plan_feature_entitlements e on e.plan_id=s.plan_id and e.enabled
   join public.billing_plans p on p.id=s.plan_id and p.active
   where s.user_id=p_user_id
     and (s.workspace_id=p_workspace_id or (s.workspace_id is null and p.family='personal'))
     and s.status='active'
     and e.feature_key=p_feature_key
 )
 or (
   p_feature_key in ('statement_uploads','csv_uploads','jpg_uploads','png_uploads','password_protected_pdf',
     'global_bank_support','global_currency_support','ocr','transaction_extraction','transaction_cleaning',
     'merchant_naming','categorization','payment_rail_intelligence','transfer_detection','refund_detection',
     'fee_detection','recurring_detection','subscription_detection','duplicate_detection','basic_dashboard',
     'basic_spending_analytics','basic_budgets','csv_export','xlsx_export','basic_money_assistant')
   and not exists(
     select 1 from public.subscriptions s
     join public.billing_plans p on p.id=s.plan_id
     where s.user_id=p_user_id and p.family='personal' and s.status='active'
   )
 );
$$;

revoke all on function public.has_plan_feature(uuid,uuid,text) from public;
grant execute on function public.has_plan_feature(uuid,uuid,text) to authenticated, service_role;
