create function public.personal_analytics(p_from date default null,p_to date default null,p_currency text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare ws uuid; ccy text; currencies jsonb; result jsonb;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select id into ws from workspaces where owner_id=auth.uid() and workspace_type='personal' limit 1;
 if ws is null then raise exception 'workspace_not_found'; end if;
 if p_from>p_to then raise exception 'invalid_date_range'; end if;
 select coalesce(jsonb_agg(currency order by currency),'[]'::jsonb) into currencies from
 (select distinct coalesce(currency,'XXX') currency from transactions where workspace_id=ws and (p_from is null or transaction_date>=p_from) and (p_to is null or transaction_date<=p_to)) c;
 ccy:=coalesce(p_currency,currencies->>0,'XXX');
 if ccy !~ '^[A-Z]{3}$' then raise exception 'invalid_currency'; end if;
 with selected as materialized (
  select * from transactions where workspace_id=ws and coalesce(currency,'XXX')=ccy and (p_from is null or transaction_date>=p_from) and (p_to is null or transaction_date<=p_to)
 ), totals as (
  select count(*) count,count(*) filter(where direction='credit') credits,count(*) filter(where direction='debit') debits,
  coalesce(sum(amount) filter(where direction='credit'),0) income,coalesce(sum(amount) filter(where direction='debit'),0) expenses from selected
 ), months as (
  select to_char(transaction_date,'YYYY-MM') key,coalesce(sum(amount) filter(where direction='credit'),0)::text income,
  coalesce(sum(amount) filter(where direction='debit'),0)::text expense,count(*) count from selected group by 1 order by 1 desc limit 8
 ), merchants as (
  select coalesce(nullif(trim(merchant_name),''),description,'Unidentified transaction') name,sum(amount) amount,count(*) count from selected where direction='debit' group by 1 order by 2 desc limit 8
 ), cats as (
  select coalesce(c.name,'Uncategorized') name,sum(s.amount) amount,count(*) count from selected s left join categories c on c.id=s.category_id where s.direction='debit' group by 1 order by 2 desc limit 8
 ) select jsonb_build_object('currency',ccy,'currencies',currencies,'count',t.count,'credits',t.credits,'debits',t.debits,'income',t.income::text,'expenses',t.expenses::text,'net',(t.income-t.expenses)::text,
 'months',coalesce((select jsonb_agg(to_jsonb(m) order by key) from months m),'[]'::jsonb),
 'merchants',coalesce((select jsonb_agg(jsonb_build_object('name',name,'amount',amount::text,'count',count) order by amount desc) from merchants),'[]'::jsonb),
 'categories',coalesce((select jsonb_agg(jsonb_build_object('name',name,'amount',amount::text,'count',count) order by amount desc) from cats),'[]'::jsonb)) into result from totals t;
 return result;
end; $$;
revoke all on function public.personal_analytics(date,date,text) from public,anon;
grant execute on function public.personal_analytics(date,date,text) to authenticated;
