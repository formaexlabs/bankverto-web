-- Match the production char(3) currency column to the RPC text contract.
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
      t.currency::text as currency,t.subscription,t.recurring,t.amount,t.transaction_date,t.statement_sequence,t.id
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

