
create or replace function public.current_personal_plan(p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path=public
as $$
  select s.plan_id
  from public.subscriptions s
  join public.billing_plans p on p.id=s.plan_id
  where p_user_id = auth.uid()
    and s.user_id = auth.uid()
    and p.family='personal'
    and s.status='active'
    and p.active=true
  order by s.created_at desc
  limit 1;
$$;

create or replace function public.get_effective_personal_entitlements(p_user_id uuid)
returns table(plan_id uuid, plan_code text, upload_limit integer, page_limit integer)
language sql
stable
security definer
set search_path=public
as $$
 select p.id,p.code,p.upload_limit,p.page_limit
 from public.billing_plans p
 left join public.subscriptions s
   on s.plan_id=p.id and s.user_id=auth.uid() and s.status='active'
 where p_user_id = auth.uid()
   and p.family='personal'
   and p.active=true
   and (
     p.code='personal_free' and not exists (
       select 1 from public.subscriptions sx
       join public.billing_plans px on px.id=sx.plan_id
       where sx.user_id=auth.uid() and px.family='personal' and sx.status='active'
     )
     or s.id is not null
   )
 order by case when s.id is not null then 0 else 1 end, p.created_at
 limit 1;
$$;

create or replace function public.get_monthly_personal_usage(p_user_id uuid)
returns table(upload_count bigint, page_count bigint)
language sql
stable
security definer
set search_path=public
as $$
 select count(distinct d.id),
        coalesce(sum(d.page_count),0)
 from public.documents d
 join public.workspaces w on w.id=d.workspace_id
 where p_user_id = auth.uid()
   and w.owner_id=auth.uid()
   and w.workspace_type='personal'
   and d.created_at >= date_trunc('month',now());
$$;

create or replace function public.has_plan_feature(p_user_id uuid, p_workspace_id uuid, p_feature_key text)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
 select p_user_id = auth.uid() and (
   exists(
     select 1
     from public.subscriptions s
     join public.plan_feature_entitlements e on e.plan_id=s.plan_id and e.enabled
     join public.billing_plans p on p.id=s.plan_id and p.active
     where s.user_id=auth.uid()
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
       where s.user_id=auth.uid() and p.family='personal' and s.status='active'
     )
   )
 );
$$;
