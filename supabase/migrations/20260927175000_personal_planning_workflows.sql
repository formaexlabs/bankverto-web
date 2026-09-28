-- Personal planning, recurring insights, and account organization.
-- These workflows are deliberately workspace-scoped and server-enforced.

create table if not exists public.personal_budgets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  monthly_limit numeric(18,2) not null check (monthly_limit > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists personal_budgets_workspace_idx on public.personal_budgets(workspace_id,active);
create unique index if not exists personal_budgets_category_currency_unique
  on public.personal_budgets(workspace_id,category_id,currency)
  where category_id is not null and active;

alter table public.personal_budgets enable row level security;
drop policy if exists personal_budgets_owner_access on public.personal_budgets;
create policy personal_budgets_owner_access on public.personal_budgets
for all to authenticated
using (exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=auth.uid()))
with check (created_by=auth.uid() and exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=auth.uid()));

grant select,insert,update,delete on public.personal_budgets to authenticated;
grant all on public.personal_budgets to service_role;

create or replace function public.enforce_personal_budget_entitlement()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then
    if auth.role()='service_role' then return new; end if;
    raise exception 'authentication_required';
  end if;
  if not public.has_plan_feature(auth.uid(),new.workspace_id,'basic_budgets') then
    raise exception 'budget_plan_required';
  end if;
  if new.category_id is not null and not exists(
    select 1 from public.categories c where c.id=new.category_id and (c.workspace_id is null or c.workspace_id=new.workspace_id)
  ) then raise exception 'category_workspace_mismatch'; end if;
  new.updated_at=now();
  return new;
end; $$;
drop trigger if exists personal_budget_entitlement on public.personal_budgets;
create trigger personal_budget_entitlement before insert or update on public.personal_budgets
for each row execute function public.enforce_personal_budget_entitlement();

create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  institution text,
  account_type text not null default 'bank' check (account_type in ('bank','credit_card','cash','wallet','investment','other')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  last4 text check (last4 is null or last4 ~ '^[A-Za-z0-9]{2,8}$'),
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists financial_accounts_workspace_idx on public.financial_accounts(workspace_id,active,created_at);

alter table public.financial_accounts enable row level security;
drop policy if exists financial_accounts_owner_access on public.financial_accounts;
create policy financial_accounts_owner_access on public.financial_accounts
for all to authenticated
using (exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=auth.uid()))
with check (created_by=auth.uid() and exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=auth.uid()));

grant select on public.financial_accounts to authenticated;
revoke insert,update,delete on public.financial_accounts from authenticated;
grant all on public.financial_accounts to service_role;

alter table public.documents add column if not exists financial_account_id uuid references public.financial_accounts(id) on delete set null;
create index if not exists documents_financial_account_idx on public.documents(financial_account_id) where financial_account_id is not null;

create or replace function public.create_personal_financial_account(
  p_name text,p_institution text default null,p_account_type text default 'bank',p_currency text default 'INR',p_last4 text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_workspace uuid; v_count integer; v_id uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select id into v_workspace from public.workspaces
    where owner_id=auth.uid() and workspace_type='personal' order by created_at limit 1;
  if v_workspace is null then raise exception 'personal_workspace_required'; end if;
  if length(trim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'invalid_account_name'; end if;
  if p_account_type not in ('bank','credit_card','cash','wallet','investment','other') then raise exception 'invalid_account_type'; end if;
  p_currency:=upper(trim(coalesce(p_currency,'')));
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'invalid_currency'; end if;
  if p_last4 is not null and trim(p_last4) !~ '^[A-Za-z0-9]{2,8}$' then raise exception 'invalid_account_suffix'; end if;
  select count(*) into v_count from public.financial_accounts where workspace_id=v_workspace and active;
  if v_count>=1 and not public.has_plan_feature(auth.uid(),v_workspace,'multiple_accounts') then
    raise exception 'multiple_accounts_plan_required';
  end if;
  insert into public.financial_accounts(workspace_id,name,institution,account_type,currency,last4,created_by)
  values(v_workspace,trim(p_name),nullif(trim(coalesce(p_institution,'')),''),p_account_type,p_currency,nullif(trim(coalesce(p_last4,'')),''),auth.uid())
  returning id into v_id;
  return v_id;
end; $$;
revoke all on function public.create_personal_financial_account(text,text,text,text,text) from public,anon;
grant execute on function public.create_personal_financial_account(text,text,text,text,text) to authenticated;

create or replace function public.update_personal_financial_account(
  p_account_id uuid,p_name text,p_institution text,p_account_type text,p_currency text,p_last4 text,p_active boolean
) returns void language plpgsql security definer set search_path=public as $$
declare v_workspace uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select a.workspace_id into v_workspace from public.financial_accounts a join public.workspaces w on w.id=a.workspace_id
    where a.id=p_account_id and w.owner_id=auth.uid() and w.workspace_type='personal';
  if v_workspace is null then raise exception 'account_not_found'; end if;
  if length(trim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'invalid_account_name'; end if;
  if p_account_type not in ('bank','credit_card','cash','wallet','investment','other') then raise exception 'invalid_account_type'; end if;
  p_currency:=upper(trim(coalesce(p_currency,'')));
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'invalid_currency'; end if;
  if p_last4 is not null and trim(p_last4) !~ '^[A-Za-z0-9]{2,8}$' then raise exception 'invalid_account_suffix'; end if;
  update public.financial_accounts set name=trim(p_name),institution=nullif(trim(coalesce(p_institution,'')),''),
    account_type=p_account_type,currency=p_currency,last4=nullif(trim(coalesce(p_last4,'')),''),
    active=coalesce(p_active,true),updated_at=now() where id=p_account_id;
end; $$;
revoke all on function public.update_personal_financial_account(uuid,text,text,text,text,text,boolean) from public,anon;
grant execute on function public.update_personal_financial_account(uuid,text,text,text,text,text,boolean) to authenticated;

create or replace function public.set_document_financial_account(p_document_id uuid,p_account_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_workspace uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select d.workspace_id into v_workspace from public.documents d join public.workspaces w on w.id=d.workspace_id
  where d.id=p_document_id and w.workspace_type='personal' and w.owner_id=auth.uid();
  if v_workspace is null then raise exception 'document_not_found'; end if;
  if p_account_id is not null and not exists(select 1 from public.financial_accounts a where a.id=p_account_id and a.workspace_id=v_workspace and a.active)
    then raise exception 'account_not_found'; end if;
  update public.documents set financial_account_id=p_account_id where id=p_document_id;
end; $$;
revoke all on function public.set_document_financial_account(uuid,uuid) from public,anon;
grant execute on function public.set_document_financial_account(uuid,uuid) to authenticated;

create or replace function public.get_personal_budget_summary(p_month date default null)
returns table(
  budget_id uuid,name text,category_id uuid,category_name text,currency text,monthly_limit numeric,
  spent numeric,remaining numeric,utilization numeric
) language plpgsql stable security definer set search_path=public as $$
declare v_workspace uuid; v_month date;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select id into v_workspace from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at limit 1;
  if v_workspace is null then raise exception 'personal_workspace_required'; end if;
  v_month:=date_trunc('month',coalesce(p_month,current_date))::date;
  return query
  select b.id,b.name,b.category_id,coalesce(c.name,'All expenses'),b.currency,b.monthly_limit,
    coalesce(sum(t.amount) filter(where t.direction='debit'),0)::numeric as spent,
    (b.monthly_limit-coalesce(sum(t.amount) filter(where t.direction='debit'),0))::numeric as remaining,
    case when b.monthly_limit>0 then round(coalesce(sum(t.amount) filter(where t.direction='debit'),0)/b.monthly_limit*100,2) else 0 end::numeric
  from public.personal_budgets b
  left join public.categories c on c.id=b.category_id
  left join public.transactions t on t.workspace_id=b.workspace_id
    and t.currency=b.currency and t.transaction_date>=v_month and t.transaction_date<(v_month+interval '1 month')::date
    and (b.category_id is null or t.category_id=b.category_id)
  where b.workspace_id=v_workspace and b.active
  group by b.id,b.name,b.category_id,c.name,b.currency,b.monthly_limit
  order by b.name;
end; $$;
revoke all on function public.get_personal_budget_summary(date) from public,anon;
grant execute on function public.get_personal_budget_summary(date) to authenticated;

create or replace function public.get_personal_recurring_insights(p_from date default null,p_to date default null)
returns table(
  merchant_name text,currency text,is_subscription boolean,is_recurring boolean,transaction_count bigint,
  average_amount numeric,min_amount numeric,max_amount numeric,latest_amount numeric,previous_amount numeric,
  latest_date date,previous_date date,interval_days numeric
) language plpgsql stable security definer set search_path=public as $$
declare v_workspace uuid; v_from date; v_to date;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select id into v_workspace from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at limit 1;
  if v_workspace is null then raise exception 'personal_workspace_required'; end if;
  v_from:=coalesce(p_from,(current_date-interval '18 months')::date);
  v_to:=coalesce(p_to,current_date);
  if v_from>v_to or v_to-v_from>1096 then raise exception 'invalid_date_range'; end if;
  return query
  with source as (
    select coalesce(nullif(trim(t.merchant_name),''),nullif(trim(t.description),''),nullif(trim(t.merchant_raw),''),'Unknown') as merchant,
      t.currency,t.subscription,t.recurring,t.amount,t.transaction_date,t.statement_sequence,t.id
    from public.transactions t
    where t.workspace_id=v_workspace and t.direction='debit' and (t.subscription or t.recurring)
      and t.transaction_date between v_from and v_to
  ), grouped as (
    select s.merchant,s.currency,bool_or(s.subscription) subscription,bool_or(s.recurring) recurring,count(*) tx_count,
      avg(s.amount) avg_amount,min(s.amount) min_amount,max(s.amount) max_amount,
      array_agg(s.amount order by s.transaction_date desc,s.statement_sequence desc nulls last,s.id desc) amounts,
      array_agg(s.transaction_date order by s.transaction_date desc,s.statement_sequence desc nulls last,s.id desc) dates
    from source s group by s.merchant,s.currency
  )
  select g.merchant,g.currency,g.subscription,g.recurring,g.tx_count,round(g.avg_amount,2),g.min_amount,g.max_amount,
    g.amounts[1],case when array_length(g.amounts,1)>=2 then g.amounts[2] end,
    g.dates[1],case when array_length(g.dates,1)>=2 then g.dates[2] end,
    case when array_length(g.dates,1)>=2 then round(((g.dates[1]-g.dates[array_length(g.dates,1)])::numeric)/(array_length(g.dates,1)-1),1) end
  from grouped g order by g.dates[1] desc,g.merchant;
end; $$;
revoke all on function public.get_personal_recurring_insights(date,date) from public,anon;
grant execute on function public.get_personal_recurring_insights(date,date) to authenticated;
