-- Personal subscription revoke/suppress + per-account Workers AI Neuron metering.
-- Adds only what the schema lacked. Humanized descriptions and manual locks already
-- exist (transactions.description / manual_description, 20261201090000).

-- Stable key for a merchant so a revoked subscription stays revoked across uploads.
create or replace function public.subscription_pattern_key(p_name text)
returns text language sql immutable parallel safe set search_path='' as $$
  select left(btrim(regexp_replace(lower(coalesce(p_name,'')),'[^a-z0-9]+',' ','g')),120)
$$;

create table if not exists public.user_subscription_suppressions(
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_pattern_key text not null check (length(merchant_pattern_key) between 1 and 120),
  display_name text,
  reason text check (reason is null or length(reason)<=500),
  suppressed_at timestamptz not null default now(),
  primary key (user_id, merchant_pattern_key)
);
alter table public.user_subscription_suppressions enable row level security;
revoke all on public.user_subscription_suppressions from anon, authenticated, public;
grant select on public.user_subscription_suppressions to authenticated;
drop policy if exists user_subscription_suppressions_owner_select on public.user_subscription_suppressions;
create policy user_subscription_suppressions_owner_select on public.user_subscription_suppressions
  for select to authenticated using (user_id = (select auth.uid()));

-- Writes go only through these owner-checked functions.
create or replace function public.revoke_personal_subscription(p_merchant_name text,p_reason text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare k text:=public.subscription_pattern_key(p_merchant_name);
begin
  if (select auth.uid()) is null then raise exception 'authentication_required'; end if;
  if k='' then raise exception 'invalid_merchant'; end if;
  insert into public.user_subscription_suppressions(user_id,merchant_pattern_key,display_name,reason)
  values((select auth.uid()),k,left(btrim(p_merchant_name),120),left(nullif(btrim(p_reason),''),500))
  on conflict (user_id,merchant_pattern_key) do update set suppressed_at=now(),reason=excluded.reason,display_name=excluded.display_name;
  return true;
end $$;

create or replace function public.restore_personal_subscription(p_merchant_name text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if (select auth.uid()) is null then raise exception 'authentication_required'; end if;
  delete from public.user_subscription_suppressions
   where user_id=(select auth.uid()) and merchant_pattern_key=public.subscription_pattern_key(p_merchant_name);
  return found;
end $$;
revoke all on function public.revoke_personal_subscription(text,text),public.restore_personal_subscription(text) from public,anon;
grant execute on function public.revoke_personal_subscription(text,text),public.restore_personal_subscription(text) to authenticated;

-- Detection now skips merchants the user revoked. Signature and columns are unchanged.
create or replace function public.get_personal_recurring_insights(p_from date default null,p_to date default null)
returns table(merchant_name text,currency text,is_subscription boolean,is_recurring boolean,transaction_count bigint,average_amount numeric,min_amount numeric,max_amount numeric,latest_amount numeric,previous_amount numeric,latest_date date,previous_date date,interval_days numeric)
language plpgsql stable set search_path to 'public','pg_temp' as $function$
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
      t.currency::text as currency,(case when recurring_classification_manual then coalesce(t.subscription,false) else (coalesce(t.subscription,false) or lower(coalesce(t.transaction_type,''))='subscription' or lower(coalesce(t.transaction_label,'')) ~ '(^|[^a-z])(subscription|auto[ -]?renewal)([^a-z]|$)') end) as subscription,coalesce(t.recurring,false) as recurring,t.amount,t.transaction_date,t.statement_sequence,t.id
    from public.transactions t
    where t.workspace_id=v_workspace and t.direction='debit' and t.amount>0 and (not t.recurring_classification_manual or t.recurring or t.subscription)
      and t.transaction_date between v_from and v_to
      and coalesce(t.transaction_type,'') not in ('transfer','cash_withdrawal','cash_deposit','refund')
      and not exists(select 1 from public.transaction_links l where l.debit_id=t.id and l.kind in ('transfer','card_settlement'))
  ), cadence as (
    select s.*,lag(s.transaction_date) over (partition by s.merchant,s.currency order by s.transaction_date,s.id) previous_day,
      lag(s.amount) over (partition by s.merchant,s.currency order by s.transaction_date,s.id) preceding_amount
    from source s
  ), grouped as (
    select s.merchant,s.currency,bool_or(s.subscription) subscription,(bool_or(s.recurring) or coalesce(bool_or(s.merchant<>'Unknown' and (s.transaction_date-s.previous_day between 25 and 35 or s.transaction_date-s.previous_day between 355 and 375) and abs(s.amount-s.preceding_amount)<=greatest(s.amount,s.preceding_amount)*0.20),false)) recurring,count(*) tx_count,
      avg(s.amount) avg_amount,min(s.amount) min_amount,max(s.amount) max_amount,
      array_agg(s.amount order by s.transaction_date desc,s.statement_sequence desc nulls last,s.id desc) amounts,
      array_agg(s.transaction_date order by s.transaction_date desc,s.statement_sequence desc nulls last,s.id desc) dates
    from cadence s group by s.merchant,s.currency
  )
  select g.merchant,g.currency,g.subscription,g.recurring,g.tx_count,round(g.avg_amount,2),g.min_amount,g.max_amount,
    g.amounts[1],case when array_length(g.amounts,1)>=2 then g.amounts[2] end,
    g.dates[1],case when array_length(g.dates,1)>=2 then g.dates[2] end,
    case when array_length(g.dates,1)>=2 then round(((g.dates[1]-g.dates[array_length(g.dates,1)])::numeric)/(array_length(g.dates,1)-1),1) end
  from grouped g
  where (g.subscription or g.recurring)
    and not exists(select 1 from public.user_subscription_suppressions x where x.user_id=auth.uid() and x.merchant_pattern_key=public.subscription_pattern_key(g.merchant))
  order by g.dates[1] desc,g.merchant;
end; $function$;

-- Independent daily Neuron meters for the two Cloudflare Workers AI accounts.
create table if not exists public.provider_rate_limit(
  account_slot text not null check (account_slot in ('vision','semantic')),
  utc_day date not null,
  estimated_neurons integer not null default 0 check (estimated_neurons>=0),
  call_count integer not null default 0 check (call_count>=0),
  updated_at timestamptz not null default now(),
  primary key (account_slot,utc_day)
);
alter table public.provider_rate_limit enable row level security;
revoke all on public.provider_rate_limit from anon,authenticated,public;
comment on table public.provider_rate_limit is 'Intentionally service-only. Daily estimated Neuron usage per Workers AI account slot; clients cannot read or change it.';

create or replace function public.record_provider_neurons(p_slot text,p_neurons integer)
returns integer language plpgsql security definer set search_path='' as $$
declare total integer;
begin
  if p_slot not in ('vision','semantic') or p_neurons is null or p_neurons<0 or p_neurons>1000000 then raise exception 'invalid_usage'; end if;
  insert into public.provider_rate_limit(account_slot,utc_day,estimated_neurons,call_count)
  values(p_slot,(now() at time zone 'utc')::date,p_neurons,1)
  on conflict (account_slot,utc_day) do update
    set estimated_neurons=public.provider_rate_limit.estimated_neurons+excluded.estimated_neurons,
        call_count=public.provider_rate_limit.call_count+1,updated_at=now()
  returning estimated_neurons into total;
  return total;
end $$;

create or replace function public.get_provider_neurons(p_slot text)
returns integer language sql stable security definer set search_path='' as $$
  select coalesce((select estimated_neurons from public.provider_rate_limit
    where account_slot=p_slot and utc_day=(now() at time zone 'utc')::date),0)
$$;
revoke all on function public.record_provider_neurons(text,integer),public.get_provider_neurons(text) from public,anon,authenticated;
grant execute on function public.record_provider_neurons(text,integer),public.get_provider_neurons(text) to service_role;
