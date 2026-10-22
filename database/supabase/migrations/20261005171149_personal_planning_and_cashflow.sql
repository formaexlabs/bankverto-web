-- Planning records are user-entered snapshots, never inferred assets or advice.
create table public.personal_planning_records(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.workspaces(id) on delete cascade,
 kind text not null check(kind in ('goal','asset','liability')),name text not null check(length(trim(name)) between 1 and 120),
 currency text not null check(currency ~ '^[A-Z]{3}$'),current_amount numeric(18,2) not null check(current_amount>=0),
 target_amount numeric(18,2) check(target_amount>0),target_date date,as_of date not null,
 annual_rate numeric(7,4) check(annual_rate between 0 and 100),monthly_payment numeric(18,2) check(monthly_payment>0),
 created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(kind<>'goal' or target_amount is not null)
);
create index personal_planning_workspace_idx on public.personal_planning_records(workspace_id,kind,updated_at);
alter table public.personal_planning_records enable row level security;
create policy planning_owner on public.personal_planning_records for all to authenticated
 using(exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=auth.uid()))
 with check(created_by=auth.uid() and exists(select 1 from public.workspaces w where w.id=workspace_id and w.workspace_type='personal' and w.owner_id=auth.uid()));
revoke all on public.personal_planning_records from public,anon,authenticated;
grant select,delete on public.personal_planning_records to authenticated;
grant insert(workspace_id,kind,name,currency,current_amount,target_amount,target_date,as_of,annual_rate,monthly_payment,created_by) on public.personal_planning_records to authenticated;
grant update(name,current_amount,target_amount,target_date,as_of,annual_rate,monthly_payment) on public.personal_planning_records to authenticated;
grant all on public.personal_planning_records to service_role;

alter table public.personal_budgets add column rollover boolean not null default false;
alter table public.personal_budgets add column rollover_start date;
create table public.budget_limit_history(
 budget_id uuid not null references public.personal_budgets(id) on delete cascade,effective_month date not null,monthly_limit numeric(18,2) not null check(monthly_limit>0),
 primary key(budget_id,effective_month)
);
alter table public.budget_limit_history enable row level security;
create policy budget_limit_read on public.budget_limit_history for select to authenticated using(exists(select 1 from public.personal_budgets b where b.id=budget_id));
revoke all on public.budget_limit_history from public,anon,authenticated;
grant select on public.budget_limit_history to authenticated;grant all on public.budget_limit_history to service_role;
insert into public.budget_limit_history(budget_id,effective_month,monthly_limit) select id,date_trunc('month',coalesce(created_at,now()))::date,monthly_limit from public.personal_budgets;

create or replace function public.record_budget_limit()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op='UPDATE' and (new.workspace_id is distinct from old.workspace_id or new.currency is distinct from old.currency or new.category_id is distinct from old.category_id or new.created_by is distinct from old.created_by) then raise exception 'budget_scope_immutable'; end if;
 if new.rollover and not public.has_plan_feature(auth.uid(),new.workspace_id,'advanced_budgeting') and auth.role()<>'service_role' then raise exception 'advanced_budgeting_required'; end if;
 if tg_op='INSERT' then
  new.rollover_start:=case when new.rollover then date_trunc('month',current_date)::date else null end;
 elsif new.rollover is distinct from old.rollover then
  new.rollover_start:=case when new.rollover then date_trunc('month',current_date)::date else null end;
 else new.rollover_start:=old.rollover_start;
 end if;
 return new;
end; $$;
create trigger budget_rollover_before before insert or update on public.personal_budgets for each row execute function public.record_budget_limit();
create or replace function public.save_budget_limit_history()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op='INSERT' or new.monthly_limit is distinct from old.monthly_limit then
 insert into public.budget_limit_history(budget_id,effective_month,monthly_limit) values(new.id,date_trunc('month',current_date)::date,new.monthly_limit)
 on conflict(budget_id,effective_month) do update set monthly_limit=excluded.monthly_limit;
 end if;return new;
end; $$;
create trigger budget_limit_after after insert or update on public.personal_budgets for each row execute function public.save_budget_limit_history();
revoke all on function public.record_budget_limit(),public.save_budget_limit_history() from public,anon,authenticated;

-- Canonical inflow/outflow stay gross. This view supplies consolidated spending
-- and refund adjustments, with exact numerics and client RLS preserved.
create view public.personal_spending_events with(security_invoker=true) as
 select t.id,t.workspace_id,t.transaction_date,t.currency,t.category_id,t.amount as amount
 from public.transactions t left join public.categories c on c.id=t.category_id
 where t.direction='debit' and not exists(select 1 from public.transaction_links l where l.debit_id=t.id and l.kind in ('transfer','card_settlement'))
 and case when c.name is not null then c.name not in ('Transfers','Investments','Cash & ATM','Refunds & Reversals') else coalesce(t.transaction_type,'') not in ('transfer','cash_withdrawal','cash_deposit','refund') end
 union all
 select credit.id,credit.workspace_id,credit.transaction_date,credit.currency,debit.category_id,-credit.amount
 from public.transaction_links l join public.transactions credit on credit.id=l.credit_id join public.transactions debit on debit.id=l.debit_id
 left join public.categories c on c.id=debit.category_id
 where l.kind='refund' and case when c.name is not null then c.name not in ('Transfers','Investments','Cash & ATM','Refunds & Reversals') else coalesce(debit.transaction_type,'') not in ('transfer','cash_withdrawal','cash_deposit','refund') end;
grant select on public.personal_spending_events to authenticated,service_role;

create or replace function public.personal_budget_planning(p_month date default null)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare ws uuid;m date;result jsonb;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select id into ws from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at limit 1;
 if ws is null then raise exception 'personal_workspace_required'; end if;
 m:=date_trunc('month',coalesce(p_month,current_date))::date;
 if m<date '2000-01-01' or m>date_trunc('month',current_date)::date then raise exception 'invalid_budget_month'; end if;
 with budgets as (
  select b.*,c.name category_name,coalesce((select h.monthly_limit from public.budget_limit_history h where h.budget_id=b.id and h.effective_month<=m order by h.effective_month desc limit 1),b.monthly_limit) as month_limit,
   case when b.rollover and b.rollover_start<=m then b.rollover_start else m end as start_month
  from public.personal_budgets b left join public.categories c on c.id=b.category_id where b.workspace_id=ws and b.active
 ),amounts as (
  select b.*,
   coalesce((select sum(coalesce((select h.monthly_limit from public.budget_limit_history h where h.budget_id=b.id and h.effective_month<=d::date order by h.effective_month desc limit 1),b.monthly_limit)) from generate_series(b.start_month::timestamp,m::timestamp,interval '1 month') d),0) as funded,
   coalesce((select sum(e.amount) from public.personal_spending_events e where e.workspace_id=ws and e.currency=b.currency and e.transaction_date>=b.start_month and e.transaction_date<m+interval '1 month' and (b.category_id is null or e.category_id=b.category_id)),0) as total_spent,
   coalesce((select sum(e.amount) from public.personal_spending_events e where e.workspace_id=ws and e.currency=b.currency and e.transaction_date>=m and e.transaction_date<m+interval '1 month' and (b.category_id is null or e.category_id=b.category_id)),0) as month_spent
  from budgets b
 ) select coalesce(jsonb_agg(jsonb_build_object('budget_id',id,'name',name,'category_id',category_id,'category_name',coalesce(category_name,'All expenses'),'currency',currency,'monthly_limit',month_limit::text,'rollover',rollover,'carry',(funded-month_limit-total_spent+month_spent)::text,'allowance',(funded-total_spent+month_spent)::text,'spent',month_spent::text,'remaining',(funded-total_spent)::text,'utilization',case when funded-total_spent+month_spent>0 then round(month_spent/(funded-total_spent+month_spent)*100,2)::text else '0' end) order by name),'[]'::jsonb) into result from amounts;
 return result;
end; $$;
revoke all on function public.personal_budget_planning(date) from public,anon;
grant execute on function public.personal_budget_planning(date) to authenticated;

create or replace function public.personal_analytics(p_from date default null,p_to date default null,p_currency text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare ws uuid;ccy text;currencies jsonb;result jsonb;advanced boolean;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select id into ws from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at,id limit 1;
 if ws is null then raise exception 'workspace_not_found'; end if;
 if not public.has_plan_feature(auth.uid(),ws,'basic_analytics') then raise exception 'analytics_plan_required'; end if;
 advanced:=public.has_plan_feature(auth.uid(),ws,'advanced_analytics');
 if p_from>p_to then raise exception 'invalid_date_range'; end if;
 select coalesce(jsonb_agg(currency order by currency),'[]'::jsonb) into currencies from
 (select distinct coalesce(currency,'XXX') currency from public.transactions where workspace_id=ws and (p_from is null or transaction_date>=p_from) and (p_to is null or transaction_date<=p_to)) c;
 ccy:=coalesce(p_currency,currencies->>0,'XXX');if ccy !~ '^[A-Z]{3}$' then raise exception 'invalid_currency'; end if;
 with selected as materialized (
  select * from public.transactions t where t.workspace_id=ws and coalesce(t.currency,'XXX')=ccy and (p_from is null or t.transaction_date>=p_from) and (p_to is null or t.transaction_date<=p_to)
 ),events as materialized (
  select * from public.personal_spending_events e where e.workspace_id=ws and e.currency=ccy and (p_from is null or e.transaction_date>=p_from) and (p_to is null or e.transaction_date<=p_to)
 ),totals as (
  select count(*) count,count(*) filter(where direction='credit') credits,count(*) filter(where direction='debit') debits,
   coalesce(sum(amount) filter(where direction='credit'),0) inflow,coalesce(sum(amount) filter(where direction='debit'),0) outflow,min(transaction_date) first_date,max(transaction_date) last_date,
   coalesce(sum(amount) filter(where direction='credit' and not exists(select 1 from public.transaction_links l where l.credit_id=selected.id)),0) adjusted_income
  from selected
 ),event_totals as (
  select coalesce(sum(amount),0) spending,count(*) filter(where amount>0) spending_count from events
 ),gross_months as (
  select to_char(transaction_date,'YYYY-MM') key,coalesce(sum(amount) filter(where direction='credit'),0)::text inflow,coalesce(sum(amount) filter(where direction='debit'),0)::text outflow,count(*) count from selected group by 1
 ),months as (
  select m.*,coalesce((select sum(e.amount) from events e where to_char(e.transaction_date,'YYYY-MM')=m.key),0)::text spending from gross_months m order by key desc limit case when advanced then 8 else 3 end
 ),merchants as (
  select coalesce(nullif(trim(t.merchant_name),''),t.description,'Unidentified transaction') name,sum(e.amount) amount,count(*) count
  from events e join public.transactions t on t.id=coalesce((select l.debit_id from public.transaction_links l where l.credit_id=e.id and l.kind='refund'),e.id)
  group by 1 order by 2 desc limit case when advanced then 8 else 3 end
 ),cats as (
  select coalesce(c.name,'Uncategorized') name,sum(e.amount) amount,count(*) count from events e left join public.categories c on c.id=e.category_id group by 1 order by 2 desc limit case when advanced then 8 else 3 end
 )
 select jsonb_build_object('currency',ccy,'currencies',currencies,'count',t.count,'credits',t.credits,'debits',t.debits,'spending_count',e.spending_count,
 'inflow',t.inflow::text,'outflow',t.outflow::text,'spending',e.spending::text,'adjusted_income',t.adjusted_income::text,
 'linked_transfer_count',(select count(*) from selected s where exists(select 1 from public.transaction_links l where (l.debit_id=s.id or l.credit_id=s.id) and l.kind in ('transfer','card_settlement'))),
 'non_spending_outflow',(t.outflow-coalesce((select sum(amount) from events where amount>0),0))::text,'net_movement',(t.inflow-t.outflow)::text,
 'income',t.inflow::text,'expenses',t.outflow::text,'net',(t.inflow-t.outflow)::text,'advanced_analytics',advanced,'history_months',case when advanced then 8 else 3 end,
 'annualized_spending',case when advanced and t.first_date is not null then round(e.spending*365/greatest(1,(t.last_date-t.first_date)+1),2)::text else null end,
 'months',coalesce((select jsonb_agg(to_jsonb(m) order by key) from months m),'[]'::jsonb),
 'merchants',coalesce((select jsonb_agg(jsonb_build_object('name',name,'amount',amount::text,'count',count) order by amount desc) from merchants),'[]'::jsonb),
 'categories',coalesce((select jsonb_agg(jsonb_build_object('name',name,'amount',amount::text,'count',count) order by amount desc) from cats),'[]'::jsonb)) into result from totals t cross join event_totals e;
 return result;
end; $$;
revoke all on function public.personal_analytics(date,date,text) from public,anon;
grant execute on function public.personal_analytics(date,date,text) to authenticated;
