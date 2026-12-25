-- One bounded round-trip for the Personal overview account balances.
-- Replaces an application loop of one documents query per account (up to 100 x 1,000 rows).
-- Read-only: membership and personal ownership are checked before any account or statement is read.

create or replace function public.statement_safe_date(p_value text)
returns date language plpgsql immutable set search_path = public
as $$
begin
  if p_value is null or p_value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null; end if;
  begin
    if to_char(p_value::date, 'YYYY-MM-DD') = p_value then return p_value::date; end if;
  exception when others then
    return null;
  end;
  return null;
end;
$$;
revoke all on function public.statement_safe_date(text) from public, anon, authenticated, service_role;

create or replace function public.get_personal_account_balances(p_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  w public.workspaces%rowtype;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  cur_fy integer := extract(year from (now() at time zone 'Asia/Kolkata'))::integer
                    - case when extract(month from (now() at time zone 'Asia/Kolkata')) < 4 then 1 else 0 end;
  result jsonb;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select * into w from public.workspaces where id = p_workspace_id;
  if w.id is null or w.workspace_type is distinct from 'personal'
     or w.owner_id is distinct from auth.uid() or not public.is_workspace_member(w.id) then
    raise exception 'workspace_access_denied';
  end if;
  -- More active accounts than the overview can present: report unavailable, never a partial list.
  if (select count(*) from public.financial_accounts where workspace_id = w.id and active) > 100 then
    return null;
  end if;

  with accounts as (
    select id, name, account_type, currency
    from public.financial_accounts
    where workspace_id = w.id and active
    order by name, id
    limit 100
  ), d1 as (
    select a.id as account_id, a.currency as acct_currency, d.review_period_start as rps, d.review_period_end as rpe,
           coalesce(d.statement_metadata, '{}'::jsonb) as md,
           count(*) over (partition by a.id) as doc_count
    from accounts a
    cross join lateral (
      select x.review_period_start, x.review_period_end, x.statement_metadata
      from public.documents x
      where x.workspace_id = w.id and x.financial_account_id = a.id and x.status = 'completed'
      order by x.created_at desc, x.id
      limit 1001
    ) d
  ), d2 as (
    select d1.*,
      coalesce((md ->> 'verification') is distinct from 'model_extracted'
        and md #>> '{balance_reconciliation,printed_order}' in ('ascending', 'descending')
        and jsonb_typeof(md #> '{balance_reconciliation,opening}') = 'string'
        and jsonb_typeof(md #> '{balance_reconciliation,closing}') = 'string'
        and md #>> '{balance_reconciliation,opening}' ~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$'
        and md #>> '{balance_reconciliation,closing}' ~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$', false) as recon_ok,
      nullif(md -> 'closing_balance', 'null'::jsonb) as cb_raw,
      nullif(md -> 'opening_balance', 'null'::jsonb) as ob_raw
    from d1
  ), d3 as (
    select d2.*,
      case when recon_ok then coalesce(cb_raw, md #> '{balance_reconciliation,closing}') else cb_raw end as cb_json
    from d2
  ), d4 as (
    select d3.account_id, d3.acct_currency, d3.doc_count, d3.rps, d3.rpe, d3.md,
      case when jsonb_typeof(cb_json) = 'string' and (cb_json #>> '{}') ~ '^-?[0-9]{1,16}([.][0-9]{1,4})?$'
           then cb_json #>> '{}' end as amount,
      coalesce(md ->> 'closing_balance_check', md ->> 'closing_check',
               case when recon_ok and cb_raw is null then 'matched' end) as ccheck,
      coalesce(md ->> 'net_change_check',
               case when recon_ok and ob_raw is null and cb_raw is null then 'matched' end) as ncheck,
      md ->> 'currency' as md_currency,
      coalesce(md ->> 'review_pending_count', '') not in ('', '0', 'false')
        and coalesce(md ->> 'review_pending_count', '') !~ '^0+([.]0+)?$' as pending,
      public.statement_safe_date(coalesce(rpe::text,
        case when md ->> 'period_source' = 'statement_label' then md ->> 'period_end' end)) as bal_date,
      public.statement_safe_date(coalesce(rps::text,
        case when md ->> 'period_source' = 'statement_label' then md ->> 'period_start' end)) as p_start
    from d3
  ), latest as (
    select account_id, max(bal_date) as latest_date
    from d4 where bal_date is not null group by account_id
  ), tied as (
    -- Every statement ending on the latest date must agree; a tie that disagrees yields no balance.
    select d4.account_id,
      bool_and(d4.amount is not null and d4.md_currency = d4.acct_currency
               and coalesce(d4.ccheck, '') not in ('ambiguous', 'mismatch') and not d4.pending)
        and count(distinct d4.amount) = 1 as balance_ok,
      min(d4.amount) as amount,
      bool_and(d4.ccheck = 'matched' and d4.ncheck = 'matched') as verified
    from d4 join latest l on l.account_id = d4.account_id and l.latest_date = d4.bal_date
    group by d4.account_id
  ), per as (
    select account_id, doc_count,
      p_start as ps, bal_date as pe,
      (p_start is not null and bal_date is not null and p_start <= bal_date and bal_date <= today
       and (md_currency is null or md_currency = acct_currency)) as valid
    from d4
  ), fy as (
    select a.id as account_id,
      case when bool_or(p.valid) and not bool_or(p.valid and p.pe >= make_date(cur_fy, 4, 1))
           then extract(year from max(p.pe) filter (where p.valid))::integer
                - case when extract(month from max(p.pe) filter (where p.valid)) < 4 then 1 else 0 end
           else cur_fy end as fy_year
    from accounts a left join per p on p.account_id = a.id
    group by a.id
  ), fy2 as (
    select account_id, fy_year,
      case when fy_year < cur_fy then make_date(fy_year + 1, 3, 31)
           else (date_trunc('month', today::timestamp) - interval '1 day')::date end as through
    from fy
  ), missing as (
    select f.account_id,
      count(*) filter (where exists (
        select 1 from generate_series(m.s, m.e, interval '1 day') g(day)
        where not exists (
          select 1 from per p
          where p.account_id = f.account_id and p.valid and g.day::date between p.ps and p.pe))) as missing_count
    from fy2 f
    cross join lateral (
      select (make_date(f.fy_year, 4, 1) + make_interval(months => i))::date as s,
             (make_date(f.fy_year, 4, 1) + make_interval(months => i + 1))::date - 1 as e
      from generate_series(0, 11) i
    ) m
    where m.e <= f.through
    group by f.account_id
  ), unknown as (
    select account_id, count(*) filter (where not valid) as unknown_count, max(doc_count) as doc_count
    from per group by account_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'name', a.name, 'accountType', a.account_type, 'currency', a.currency,
      'balance', case when coalesce(u.doc_count, 0) > 1000 or not coalesce(t.balance_ok, false) then null else t.amount end,
      'date', case when coalesce(u.doc_count, 0) > 1000 then null else l.latest_date end,
      'verified', coalesce(u.doc_count, 0) <= 1000 and coalesce(t.balance_ok, false) and coalesce(t.verified, false),
      'missingPeriods', case when coalesce(u.doc_count, 0) > 1000 then null else coalesce(m.missing_count, 0) end,
      'unknownPeriods', case when coalesce(u.doc_count, 0) > 1000 then null else coalesce(u.unknown_count, 0) end,
      'truncated', coalesce(u.doc_count, 0) > 1000
    ) order by a.name, a.id), '[]'::jsonb)
  into result
  from accounts a
  left join latest l on l.account_id = a.id
  left join tied t on t.account_id = a.id
  left join missing m on m.account_id = a.id
  left join unknown u on u.account_id = a.id;
  return result;
end;
$$;
revoke all on function public.get_personal_account_balances(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_personal_account_balances(uuid) to authenticated;
comment on function public.get_personal_account_balances(uuid) is
  'Authenticated Personal-workspace owner only. One bounded read (100 active accounts, 1,000 completed statements each) returning the latest agreed closing balance, latest statement date, verification state and missing/unknown statement-period counts. Periods use stated dates only; statements without one count as unknown.';
