-- Enforce feature-based plan differentiation and remove public API access from all plans.

update public.billing_plans
set features=coalesce(features,'[]'::jsonb)-'api_access',updated_at=now()
where coalesce(features,'[]'::jsonb)?'api_access';

delete from public.plan_feature_entitlements where feature_key='api_access';

create or replace function public.enforce_personal_budget_entitlement()
returns trigger language plpgsql security definer set search_path='public' as $function$
declare v_active integer;
begin
 if auth.uid() is null then
  if auth.role()='service_role' then return new; end if;
  raise exception 'authentication_required';
 end if;
 if not public.has_plan_feature(auth.uid(),new.workspace_id,'basic_budgets') then raise exception 'budget_plan_required'; end if;
 if new.category_id is not null and not exists(select 1 from public.categories c where c.id=new.category_id and (c.workspace_id is null or c.workspace_id=new.workspace_id)) then raise exception 'category_workspace_mismatch'; end if;
 if coalesce(new.active,true) and not public.has_plan_feature(auth.uid(),new.workspace_id,'advanced_budgeting') then
  select count(*) into v_active from public.personal_budgets b where b.workspace_id=new.workspace_id and b.active and (tg_op='INSERT' or b.id<>new.id);
  if v_active>=3 then raise exception 'basic_budget_limit_reached'; end if;
 end if;
 new.updated_at=now();return new;
end;$function$;

create or replace function public.personal_analytics(p_from date default null,p_to date default null,p_currency text default null)
returns jsonb language plpgsql security definer set search_path=public as $function$
declare ws uuid;ccy text;currencies jsonb;result jsonb;v_advanced boolean;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select id into ws from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at,id limit 1;
 if ws is null then raise exception 'workspace_not_found'; end if;
 if not public.has_plan_feature(auth.uid(),ws,'basic_analytics') then raise exception 'analytics_plan_required'; end if;
 v_advanced:=public.has_plan_feature(auth.uid(),ws,'advanced_analytics');
 if p_from is not null and p_to is not null and p_from>p_to then raise exception 'invalid_date_range'; end if;
 select coalesce(jsonb_agg(currency order by currency),'[]'::jsonb) into currencies from (
  select distinct coalesce(currency,'XXX') currency from public.transactions
  where workspace_id=ws and (p_from is null or transaction_date>=p_from) and (p_to is null or transaction_date<=p_to)
 ) c;
 ccy:=coalesce(p_currency,currencies->>0,'XXX');if ccy !~ '^[A-Z]{3}$' then raise exception 'invalid_currency'; end if;
 with selected as materialized (
  select t.*,c.name category_name from public.transactions t left join public.categories c on c.id=t.category_id
  where t.workspace_id=ws and coalesce(t.currency,'XXX')=ccy and (p_from is null or t.transaction_date>=p_from) and (p_to is null or t.transaction_date<=p_to)
 ),classified as materialized (
  select s.*,(s.direction='debit' and case when s.category_name is not null then s.category_name not in ('Transfers','Investments','Cash & ATM','Refunds & Reversals') else coalesce(s.transaction_type,'') not in ('transfer','cash_withdrawal','cash_deposit','refund') end) is_spending from selected s
 ),totals as (
  select count(*) count,count(*) filter(where direction='credit') credits,count(*) filter(where direction='debit') debits,count(*) filter(where is_spending) spending_count,
  coalesce(sum(amount) filter(where direction='credit'),0) inflow,coalesce(sum(amount) filter(where direction='debit'),0) outflow,coalesce(sum(amount) filter(where is_spending),0) spending,
  min(transaction_date) first_date,max(transaction_date) last_date from classified
 ),months as (
  select to_char(transaction_date,'YYYY-MM') key,coalesce(sum(amount) filter(where direction='credit'),0)::text inflow,coalesce(sum(amount) filter(where direction='debit'),0)::text outflow,coalesce(sum(amount) filter(where is_spending),0)::text spending,count(*) count
  from classified group by 1 order by 1 desc limit case when v_advanced then 8 else 3 end
 ),merchants as (
  select coalesce(nullif(trim(merchant_name),''),description,'Unidentified transaction') name,sum(amount) amount,count(*) count from classified where is_spending group by 1 order by 2 desc limit case when v_advanced then 8 else 3 end
 ),cats as (
  select coalesce(category_name,'Uncategorized') name,sum(amount) amount,count(*) count from classified where is_spending group by 1 order by 2 desc limit case when v_advanced then 8 else 3 end
 )
 select jsonb_build_object(
  'currency',ccy,'currencies',currencies,'count',t.count,'credits',t.credits,'debits',t.debits,'spending_count',t.spending_count,
  'inflow',t.inflow::text,'outflow',t.outflow::text,'spending',t.spending::text,'non_spending_outflow',(t.outflow-t.spending)::text,'net_movement',(t.inflow-t.outflow)::text,
  'income',t.inflow::text,'expenses',t.outflow::text,'net',(t.inflow-t.outflow)::text,'advanced_analytics',v_advanced,'history_months',case when v_advanced then 8 else 3 end,
  'annualized_spending',case when v_advanced and t.first_date is not null and t.last_date is not null then round(t.spending*365/greatest(1,(t.last_date-t.first_date)+1),2)::text else null end,
  'months',coalesce((select jsonb_agg(to_jsonb(m) order by key) from months m),'[]'::jsonb),
  'merchants',coalesce((select jsonb_agg(jsonb_build_object('name',name,'amount',amount::text,'count',count) order by amount desc) from merchants),'[]'::jsonb),
  'categories',coalesce((select jsonb_agg(jsonb_build_object('name',name,'amount',amount::text,'count',count) order by amount desc) from cats),'[]'::jsonb)
 ) into result from totals t;
 return result;
end;$function$;
revoke all on function public.personal_analytics(date,date,text) from public,anon;
grant execute on function public.personal_analytics(date,date,text) to authenticated;

create or replace function public.consume_api_quota(p_bucket text)
returns boolean language plpgsql security definer set search_path='public' as $function$
declare v_limit integer;v_count integer;v_window timestamptz;
begin
 if auth.uid() is null then return false;end if;
 v_limit:=case p_bucket when 'export' then 5 when 'assistant' then 10 when 'assistant_basic' then 10 when 'assistant_advanced' then 20 when 'assistant_pro' then 30 when 'processing' then 10 else 0 end;
 if v_limit=0 then return false;end if;
 v_window:=date_trunc('minute',clock_timestamp());
 insert into public.api_rate_buckets(user_id,bucket,window_start,requests) values(auth.uid(),p_bucket,v_window,0) on conflict(user_id,bucket) do nothing;
 update public.api_rate_buckets set requests=case when window_start=v_window then requests+1 else 1 end,window_start=v_window where user_id=auth.uid() and bucket=p_bucket returning requests into v_count;
 return coalesce(v_count,0)<=v_limit;
end;$function$;

create or replace function public.get_ca_team_directory(p_workspace_id uuid)
returns table(user_id uuid,email text,role public.app_role,client_id uuid,client_name text,created_at timestamptz)
language sql stable security definer set search_path='public','auth' as $function$
 select m.user_id,u.email,m.role,m.client_id,c.name,m.created_at
 from public.workspace_members m join auth.users u on u.id=m.user_id left join public.ca_clients c on c.id=m.client_id
 where m.workspace_id=p_workspace_id
   and exists(select 1 from public.workspaces w where w.id=p_workspace_id and w.workspace_type='ca')
   and public.is_ca_workspace_manager(p_workspace_id)
   and public.has_plan_feature(auth.uid(),p_workspace_id,'team_roles')
 order by m.created_at,m.user_id;
$function$;

create or replace function public.assign_ca_workspace_member_client(p_workspace_id uuid,p_user_id uuid,p_client_id uuid default null)
returns jsonb language plpgsql security definer set search_path='public' as $function$
declare v_role public.app_role;v_owner uuid;v_client_name text;
begin
 if auth.uid() is null or not public.is_ca_workspace_manager(p_workspace_id) then raise exception 'workspace_manager_required' using errcode='42501';end if;
 if not public.has_plan_feature(auth.uid(),p_workspace_id,'client_assignment') then raise exception 'client_assignment_plan_required' using errcode='42501';end if;
 select owner_id into v_owner from public.workspaces where id=p_workspace_id and workspace_type='ca';
 if v_owner is null then raise exception 'ca_workspace_not_found' using errcode='P0002';end if;
 select role into v_role from public.workspace_members where workspace_id=p_workspace_id and user_id=p_user_id for update;
 if v_role is null then raise exception 'member_not_found' using errcode='P0002';end if;
 if p_user_id=v_owner or v_role='admin' then raise exception 'manager_assignment_denied' using errcode='42501';end if;
 if p_client_id is not null then
  select name into v_client_name from public.ca_clients where id=p_client_id and workspace_id=p_workspace_id and status='active';
  if v_client_name is null then raise exception 'client_not_found' using errcode='P0002';end if;
 end if;
 update public.workspace_members set client_id=p_client_id where workspace_id=p_workspace_id and user_id=p_user_id and role='user';
 if not found then raise exception 'member_not_assignable';end if;
 return jsonb_build_object('user_id',p_user_id,'client_id',p_client_id,'client_name',v_client_name);
end;$function$;
