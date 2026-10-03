-- Fix review confirmation atomicity and accounting semantics in analytics.

create or replace function public.update_transaction_review(
  p_transaction_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $function$
declare
  v_user uuid:=auth.uid();
  v_tx public.transactions%rowtype;
  v_workspace_type text;
  v_owner uuid;
  v_category uuid;
  v_merchant_name text;
  v_description text;
  v_review boolean;
  v_result jsonb;
begin
  if v_user is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_transaction_id is null or p_patch is null or jsonb_typeof(p_patch)<>'object' or jsonb_object_length(p_patch)=0 then raise exception 'invalid_transaction_patch'; end if;
  if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('merchant_name','description','category_id','review_required')) then raise exception 'invalid_transaction_patch'; end if;
  select * into v_tx from public.transactions where id=p_transaction_id for update;
  if v_tx.id is null then raise exception 'transaction_not_found' using errcode='P0002'; end if;
  select workspace_type,owner_id into v_workspace_type,v_owner from public.workspaces where id=v_tx.workspace_id;
  if v_workspace_type='personal' then
    if v_owner is distinct from v_user and not public.is_admin() then raise exception 'transaction_access_denied' using errcode='42501'; end if;
  elsif v_workspace_type='ca' then
    if not public.is_ca_workspace_manager(v_tx.workspace_id) and not public.is_admin() then raise exception 'transaction_access_denied' using errcode='42501'; end if;
  else raise exception 'transaction_access_denied' using errcode='42501'; end if;
  if p_patch ? 'merchant_name' then
    if jsonb_typeof(p_patch->'merchant_name')<>'string' then raise exception 'invalid_merchant_name'; end if;
    v_merchant_name:=trim(p_patch->>'merchant_name');
    if length(v_merchant_name) not between 1 and 300 then raise exception 'invalid_merchant_name'; end if;
  end if;
  if p_patch ? 'description' then
    if jsonb_typeof(p_patch->'description')<>'string' then raise exception 'invalid_description'; end if;
    v_description:=p_patch->>'description'; if length(v_description)>2000 then raise exception 'invalid_description'; end if;
  end if;
  if p_patch ? 'review_required' then
    if jsonb_typeof(p_patch->'review_required')<>'boolean' then raise exception 'invalid_review_flag'; end if;
    v_review:=(p_patch->>'review_required')::boolean;
  end if;
  if p_patch ? 'category_id' then
    if jsonb_typeof(p_patch->'category_id')='null' then v_category:=null;
    elsif jsonb_typeof(p_patch->'category_id')='string' and (p_patch->>'category_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
      v_category:=(p_patch->>'category_id')::uuid;
      if not exists(select 1 from public.categories c where c.id=v_category and (c.workspace_id is null or c.workspace_id=v_tx.workspace_id)) then raise exception 'category_not_available'; end if;
    else raise exception 'invalid_category'; end if;
  end if;
  update public.transactions t set
    merchant_name=case when p_patch ? 'merchant_name' then v_merchant_name else t.merchant_name end,
    merchant_name_source=case when p_patch ? 'merchant_name' then 'manual' else t.merchant_name_source end,
    merchant_name_confidence=case when p_patch ? 'merchant_name' then 1 else t.merchant_name_confidence end,
    merchant_name_incomplete=case when p_patch ? 'merchant_name' then false else t.merchant_name_incomplete end,
    description=case when p_patch ? 'description' then v_description else t.description end,
    category_id=case when p_patch ? 'category_id' then v_category else t.category_id end,
    category_source=case when p_patch ? 'category_id' then 'manual' else t.category_source end,
    category_confidence=case when p_patch ? 'category_id' and v_category is not null then 1 when p_patch ? 'category_id' then null else t.category_confidence end,
    category_review_required=case when p_patch ? 'category_id' then v_category is null else t.category_review_required end,
    category_rationale=case when p_patch ? 'category_id' and v_category is not null then 'Confirmed manually in the transaction ledger' when p_patch ? 'category_id' then 'Category cleared manually' else t.category_rationale end,
    review_required=case when p_patch ? 'review_required' then v_review else t.review_required end
  where t.id=v_tx.id;
  select jsonb_build_object('id',t.id,'merchant_raw',t.merchant_raw,'merchant_name',t.merchant_name,'merchant_name_source',t.merchant_name_source,'merchant_name_confidence',t.merchant_name_confidence,'merchant_name_incomplete',t.merchant_name_incomplete,'description',t.description,'category_id',t.category_id,'category_source',t.category_source,'category_confidence',t.category_confidence,'category_review_required',t.category_review_required,'category_rationale',t.category_rationale,'review_required',t.review_required)
  into v_result from public.transactions t where t.id=v_tx.id;
  return v_result;
end;
$function$;
revoke all on function public.update_transaction_review(uuid,jsonb) from public,anon;
grant execute on function public.update_transaction_review(uuid,jsonb) to authenticated,service_role;

create or replace function public.personal_analytics(p_from date default null,p_to date default null,p_currency text default null)
returns jsonb language plpgsql security definer set search_path=public as $function$
declare ws uuid;ccy text;currencies jsonb;result jsonb;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select id into ws from public.workspaces where owner_id=auth.uid() and workspace_type='personal' order by created_at,id limit 1;
 if ws is null then raise exception 'workspace_not_found'; end if;
 if p_from is not null and p_to is not null and p_from>p_to then raise exception 'invalid_date_range'; end if;
 select coalesce(jsonb_agg(currency order by currency),'[]'::jsonb) into currencies from (
  select distinct coalesce(currency,'XXX') currency from public.transactions where workspace_id=ws and (p_from is null or transaction_date>=p_from) and (p_to is null or transaction_date<=p_to)
 ) c;
 ccy:=coalesce(p_currency,currencies->>0,'XXX'); if ccy !~ '^[A-Z]{3}$' then raise exception 'invalid_currency'; end if;
 with selected as materialized (
  select t.*,c.name category_name from public.transactions t left join public.categories c on c.id=t.category_id
  where t.workspace_id=ws and coalesce(t.currency,'XXX')=ccy and (p_from is null or t.transaction_date>=p_from) and (p_to is null or t.transaction_date<=p_to)
 ),classified as materialized (
  select s.*,(s.direction='debit' and case when s.category_name is not null then s.category_name not in ('Transfers','Investments','Cash & ATM','Refunds & Reversals') else coalesce(s.transaction_type,'') not in ('transfer','cash_withdrawal','cash_deposit','refund') end) is_spending from selected s
 ),totals as (
  select count(*) count,count(*) filter(where direction='credit') credits,count(*) filter(where direction='debit') debits,count(*) filter(where is_spending) spending_count,
  coalesce(sum(amount) filter(where direction='credit'),0) inflow,coalesce(sum(amount) filter(where direction='debit'),0) outflow,coalesce(sum(amount) filter(where is_spending),0) spending from classified
 ),months as (
  select to_char(transaction_date,'YYYY-MM') key,coalesce(sum(amount) filter(where direction='credit'),0)::text inflow,coalesce(sum(amount) filter(where direction='debit'),0)::text outflow,coalesce(sum(amount) filter(where is_spending),0)::text spending,count(*) count from classified group by 1 order by 1 desc limit 8
 ),merchants as (
  select coalesce(nullif(trim(merchant_name),''),description,'Unidentified transaction') name,sum(amount) amount,count(*) count from classified where is_spending group by 1 order by 2 desc limit 8
 ),cats as (
  select coalesce(category_name,'Uncategorized') name,sum(amount) amount,count(*) count from classified where is_spending group by 1 order by 2 desc limit 8
 )
 select jsonb_build_object('currency',ccy,'currencies',currencies,'count',t.count,'credits',t.credits,'debits',t.debits,'spending_count',t.spending_count,'inflow',t.inflow::text,'outflow',t.outflow::text,'spending',t.spending::text,'non_spending_outflow',(t.outflow-t.spending)::text,'net_movement',(t.inflow-t.outflow)::text,'income',t.inflow::text,'expenses',t.outflow::text,'net',(t.inflow-t.outflow)::text,
 'months',coalesce((select jsonb_agg(to_jsonb(m) order by key) from months m),'[]'::jsonb),
 'merchants',coalesce((select jsonb_agg(jsonb_build_object('name',name,'amount',amount::text,'count',count) order by amount desc) from merchants),'[]'::jsonb),
 'categories',coalesce((select jsonb_agg(jsonb_build_object('name',name,'amount',amount::text,'count',count) order by amount desc) from cats),'[]'::jsonb))
 into result from totals t;
 return result;
end;
$function$;
revoke all on function public.personal_analytics(date,date,text) from public,anon;
grant execute on function public.personal_analytics(date,date,text) to authenticated;

update public.transactions t set transaction_type='payment',transaction_label='Education fee payment',
 category_id=(select id from public.categories where workspace_id is null and name='Education' limit 1),
 category_source='deterministic_event',category_confidence=1,category_review_required=false,
 category_rationale='Explicit education-fee purpose in bank narration'
where t.direction='debit' and t.merchant_raw ~* '^I\.?B\.?:' and lower(t.merchant_raw) like '%fee%'
 and (lower(t.merchant_raw) like '%jee%' or lower(t.merchant_raw) like '%tuition%' or lower(t.merchant_raw) like '%school%' or lower(t.merchant_raw) like '%college%' or lower(t.merchant_raw) like '%university%' or lower(t.merchant_raw) like '%education%');
