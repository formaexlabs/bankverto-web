
create extension if not exists pgcrypto;

drop function if exists public.sync_user_entitlement(uuid);
drop table if exists public.user_entitlements;
drop table if exists public.plans;

create table public.billing_plans (
  id uuid primary key default gen_random_uuid(),
  family text not null check (family in ('personal','ca')),
  code text not null unique,
  name text not null,
  description text,
  billing_interval text not null check (billing_interval in ('monthly','yearly','custom')),
  amount_inr_paise bigint,
  page_limit integer,
  upload_limit integer,
  seat_limit integer,
  client_limit integer,
  features jsonb not null default '[]'::jsonb,
  razorpay_plan_id text unique,
  active boolean not null default true,
  sort_order integer not null default 0,
  badge text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index billing_plans_family_code_idx on public.billing_plans(family, code);
create index billing_plans_family_active_idx on public.billing_plans(family, active);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  plan_id uuid not null references public.billing_plans(id),
  billing_interval text not null check (billing_interval in ('monthly','yearly')),
  status text not null check (status in ('created','authenticated','active','pending','halted','cancelled','completed','expired','paused')) default 'created',
  razorpay_subscription_id text unique,
  razorpay_customer_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((workspace_id is null) or true)
);

create unique index subscriptions_active_user_plan_idx
on public.subscriptions(user_id, plan_id)
where status in ('created','authenticated','active','pending');

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  plan_id uuid references public.billing_plans(id),
  subscription_id uuid references public.subscriptions(id) on delete set null,
  kind text not null check (kind in ('subscription','payg')),
  status text not null check (status in ('created','authorized','captured','failed','refunded','partially_refunded')) default 'created',
  amount_inr_paise bigint not null check (amount_inr_paise > 0),
  currency text not null default 'INR',
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_invoice_id text,
  razorpay_signature text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payg_packs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  pages integer not null check (pages > 0),
  amount_inr_paise bigint not null check (amount_inr_paise > 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.payg_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  pack_id uuid references public.payg_packs(id),
  payment_transaction_id uuid references public.payment_transactions(id) on delete set null,
  pages_delta integer not null,
  reason text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index payg_credit_ledger_user_idx on public.payg_credit_ledger(user_id, created_at desc);

alter table public.billing_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.payg_packs enable row level security;
alter table public.payg_credit_ledger enable row level security;

create policy billing_plans_public_select on public.billing_plans
for select using (active = true);

create policy subscriptions_owner_select on public.subscriptions
for select using (user_id = auth.uid() or public.is_admin());

create policy payment_transactions_owner_select on public.payment_transactions
for select using (user_id = auth.uid() or public.is_admin());

create policy payg_packs_public_select on public.payg_packs
for select using (active = true);

create policy payg_ledger_owner_select on public.payg_credit_ledger
for select using (user_id = auth.uid() or public.is_admin());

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
  where s.user_id=p_user_id
    and p.family='personal'
    and s.status in ('created','authenticated','active','pending')
    and p.active=true
  order by case when s.status='active' then 0 else 1 end, s.created_at desc
  limit 1;
$$;

create or replace function public.can_upload()
returns boolean
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  v_limit integer;
  v_used integer;
begin
  if public.is_admin() then return true; end if;

  select coalesce(p.upload_limit, 0)
    into v_limit
  from public.billing_plans p
  where p.id = coalesce(public.current_personal_plan(auth.uid()), (
    select id from public.billing_plans where code='personal_free' and family='personal' and active=true limit 1
  ));

  if v_limit is null then return false; end if;

  select count(*) into v_used
  from public.documents
  where uploaded_by=auth.uid()
    and created_at >= date_trunc('month',now());

  return v_used < v_limit;
end;
$$;

revoke all on function public.current_personal_plan(uuid) from public;
grant execute on function public.current_personal_plan(uuid) to authenticated, service_role;
revoke all on function public.can_upload() from public;
grant execute on function public.can_upload() to authenticated, service_role;

insert into public.billing_plans
(family,code,name,description,billing_interval,amount_inr_paise,page_limit,upload_limit,seat_limit,client_limit,features,sort_order,badge)
values
('personal','personal_free','Free','Personal finance free forever','monthly',0,500,5,null,null,'["pdf_upload","csv_upload","jpg_upload","png_upload","encrypted_pdf","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","recurring_detection","subscription_detection","duplicate_detection","basic_dashboard","basic_analytics","basic_budgets","csv_export","xlsx_export","basic_money_assistant"]',1,null),
('personal','personal_plus','Plus','Personal finance Plus','monthly',14900,5000,50,null,null,'["all_free","advanced_analytics","advanced_budgeting","multiple_accounts","subscription_calendar","subscription_price_change_detection","annualized_spending","historical_comparisons","advanced_money_assistant","priority_processing"]',2,null),
('personal','personal_pro','Pro','Personal finance Pro','monthly',39900,20000,250,null,null,'["all_plus","advanced_cashflow","advanced_rules","advanced_reports","scheduled_exports","json_export","api_access","long_range_money_assistant","higher_processing_priority"]',3,null),
('personal','personal_plus_annual','Plus','Personal finance Plus annual','yearly',149000,5000,50,null,null,'["all_free","advanced_analytics","advanced_budgeting","multiple_accounts","subscription_calendar","subscription_price_change_detection","annualized_spending","historical_comparisons","advanced_money_assistant","priority_processing"]',4,null),
('personal','personal_pro_annual','Pro','Personal finance Pro annual','yearly',399000,20000,250,null,null,'["all_plus","advanced_cashflow","advanced_rules","advanced_reports","scheduled_exports","json_export","api_access","long_range_money_assistant","higher_processing_priority"]',5,null),
('ca','ca_solo','Solo','CA workspace Solo','monthly',79900,2000,null,1,25,'["bulk_processing","batch_processing","global_banks","global_currencies","ocr","transaction_extraction","transaction_cleaning","merchant_naming","categorization","upi_intelligence","transfer_detection","refund_detection","fee_detection","subscription_detection","duplicate_detection","reconciliation","review_queues","custom_rules","ledger_mapping","tally_exports","csv_export","xlsx_export","json_export","audit_trail","provenance"]',1,null),
('ca','ca_practice','Practice','CA workspace Practice','monthly',199900,10000,null,5,100,'["all_solo","client_portal","document_requests","team_roles","client_assignment","firm_rule_library","advanced_review_workflows","advanced_reconciliation","invoice_matching","bulk_operations","approval_workflows","advanced_reports","tally_workflows","quickbooks_workflows","xero_workflows","priority_processing","priority_support"]',2,'Most Popular'),
('ca','ca_firm','Firm','CA workspace Firm','monthly',499900,30000,null,15,null,'["all_practice","advanced_client_portal","advanced_approval_workflows","firm_automation","firm_rule_management","api_access","webhooks","accounting_integrations","scheduled_exports","advanced_audit_controls","high_volume_processing","advanced_onboarding","priority_support"]',3,null),
('ca','ca_solo_annual','Solo','CA workspace Solo annual','yearly',799000,2000,null,1,25,'["all_solo"]',4,null),
('ca','ca_practice_annual','Practice','CA workspace Practice annual','yearly',1999000,10000,null,5,100,'["all_solo","client_portal","document_requests","team_roles","client_assignment","firm_rule_library","advanced_review_workflows","advanced_reconciliation","invoice_matching","bulk_operations","approval_workflows","advanced_reports","tally_workflows","quickbooks_workflows","xero_workflows","priority_processing","priority_support"]',5,'Most Popular'),
('ca','ca_firm_annual','Firm','CA workspace Firm annual','yearly',4999000,30000,null,15,null,'["all_practice","advanced_client_portal","advanced_approval_workflows","firm_automation","firm_rule_management","api_access","webhooks","accounting_integrations","scheduled_exports","advanced_audit_controls","high_volume_processing","advanced_onboarding","priority_support"]',6,null),
('ca','ca_enterprise','Enterprise','Custom CA workspace plan','custom',null,null,null,null,null,'["all_firm","100k_page_workloads","custom_quotas","custom_capacity","dedicated_processing","sla","sso","regional_processing","data_residency","custom_integrations","api_access","webhooks","dedicated_support","enterprise_onboarding","procurement_support","custom_contracts"]',7,null)
on conflict (code) do update set
  name=excluded.name, description=excluded.description, billing_interval=excluded.billing_interval,
  amount_inr_paise=excluded.amount_inr_paise, page_limit=excluded.page_limit, upload_limit=excluded.upload_limit,
  seat_limit=excluded.seat_limit, client_limit=excluded.client_limit, features=excluded.features,
  sort_order=excluded.sort_order, badge=excluded.badge, updated_at=now();

insert into public.payg_packs(code,name,pages,amount_inr_paise,sort_order)
values
('pages_100','100 pages',100,9900,1),
('pages_500','500 pages',500,39900,2),
('pages_1000','1,000 pages',1000,69900,3),
('pages_3000','3,000 pages',3000,149900,4),
('pages_5000','5,000 pages',5000,249900,5)
on conflict (code) do update set name=excluded.name,pages=excluded.pages,amount_inr_paise=excluded.amount_inr_paise,sort_order=excluded.sort_order;

create or replace function public.touch_billing_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end;
$$;

drop trigger if exists billing_plans_updated_at on public.billing_plans;
create trigger billing_plans_updated_at before update on public.billing_plans for each row execute function public.touch_billing_updated_at();

drop trigger if exists subscriptions_updated_at on public.subscriptions;
create trigger subscriptions_updated_at before update on public.subscriptions for each row execute function public.touch_billing_updated_at();

drop trigger if exists payment_transactions_updated_at on public.payment_transactions;
create trigger payment_transactions_updated_at before update on public.payment_transactions for each row execute function public.touch_billing_updated_at();
