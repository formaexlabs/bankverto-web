-- Preserve financial calculations and plan limits; scope all analytics inputs together.
create or replace function public.personal_analytics_for_account(p_account_id uuid,p_from date default null,p_to date default null,p_currency text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare ws uuid;ccy text;currencies jsonb;result jsonb;advanced boolean;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select id into ws from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at,id limit 1;
 if ws is null then raise exception 'workspace_not_found'; end if;
 if p_account_id is not null and not exists(select 1 from public.financial_accounts a where a.id=p_account_id and a.workspace_id=ws) then raise exception 'account_access_denied'; end if;
 if not public.has_plan_feature(auth.uid(),ws,'basic_analytics') then raise exception 'analytics_plan_required'; end if;
 advanced:=public.has_plan_feature(auth.uid(),ws,'advanced_analytics');
 if p_from>p_to then raise exception 'invalid_date_range'; end if;
 select coalesce(jsonb_agg(currency order by currency),'[]'::jsonb) into currencies from
 (select distinct coalesce(t.currency,'XXX') currency from public.transactions t where t.workspace_id=ws and (p_account_id is null or exists(select 1 from public.documents d where d.id=t.document_id and d.workspace_id=ws and d.financial_account_id=p_account_id)) and (p_from is null or transaction_date>=p_from) and (p_to is null or transaction_date<=p_to)) c;
 ccy:=coalesce(p_currency,currencies->>0,'XXX');if ccy !~ '^[A-Z]{3}$' then raise exception 'invalid_currency'; end if;
 with selected as materialized (
  select * from public.transactions t where t.workspace_id=ws and (p_account_id is null or exists(select 1 from public.documents d where d.id=t.document_id and d.workspace_id=ws and d.financial_account_id=p_account_id)) and coalesce(t.currency,'XXX')=ccy and (p_from is null or t.transaction_date>=p_from) and (p_to is null or t.transaction_date<=p_to)
 ),events as materialized (
  select e.* from public.personal_spending_events e join selected s on s.id=e.id where e.workspace_id=ws and e.currency=ccy and (p_from is null or e.transaction_date>=p_from) and (p_to is null or e.transaction_date<=p_to)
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
revoke all on function public.personal_analytics_for_account(uuid,date,date,text) from public,anon,authenticated,service_role;
grant execute on function public.personal_analytics_for_account(uuid,date,date,text) to authenticated;

-- Keep the existing RPC signature and one canonical analytics implementation.
create or replace function public.personal_analytics(p_from date default null,p_to date default null,p_currency text default null)
returns jsonb language sql security invoker set search_path=public as $$
 select public.personal_analytics_for_account(null,p_from,p_to,p_currency);
$$;
revoke all on function public.personal_analytics(date,date,text) from public,anon;
grant execute on function public.personal_analytics(date,date,text) to authenticated;
comment on function public.personal_analytics_for_account(uuid,date,date,text) is
 'Personal owner analytics, optionally scoped to statements assigned to an owned account. Every metric uses the same selected transactions, including refund events on their source account. NULL preserves the consolidated view, including unassigned statements.';
