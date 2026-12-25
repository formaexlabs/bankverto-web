-- Phase 4: CA practice scale, canonical bulk-upload entitlement and tiered processing priority.
--
-- Everything here is additive. Existing functions keep their signatures so code deployed before this
-- migration runs keeps working: get_ca_invoice_register_snapshot, claim_processing_job_gated(boolean),
-- apply_ca_rule_to_unreviewed (now a thin wrapper) and create_ca_invoice (cap removed).

-- ---------------------------------------------------------------------------
-- 1. Canonical entitlements. has_plan_feature reads billing_plans.features and expands the
--    all_solo / all_practice / all_firm inheritance chain, so one key on ca_solo reaches solo,
--    practice and firm. ca_free uses a hard-coded list and therefore never inherits it.
-- ---------------------------------------------------------------------------
update public.billing_plans
set features = features || '["ca_bulk_upload"]'::jsonb, updated_at = now()
where code = 'ca_solo' and not (features ? 'ca_bulk_upload');

update public.billing_plans
set features = features || '["higher_processing_priority"]'::jsonb, updated_at = now()
where code in ('ca_firm', 'ca_firm_annual') and not (features ? 'higher_processing_priority');

-- ---------------------------------------------------------------------------
-- 2. Processing priority class (0 standard, 10 plus/practice, 20 pro/firm, 30 admin/reserved).
--    The class is stored on the job and resolved only on the server from the caller's entitlements.
--    Browsers have no write access to processing_jobs and the RPC accepts no class argument.
-- ---------------------------------------------------------------------------
alter table public.processing_jobs add column if not exists priority_class smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'processing_jobs_priority_class_check') then
    alter table public.processing_jobs
      add constraint processing_jobs_priority_class_check
      check (priority_class is null or priority_class in (0, 10, 20, 30));
  end if;
end $$;

create index if not exists processing_jobs_queued_class_idx
  on public.processing_jobs (priority_class, updated_at) where status = 'queued';

create or replace function public.resolve_processing_priority_class(p_user_id uuid, p_workspace_id uuid)
returns smallint
language plpgsql
stable
security definer
set search_path to public, pg_temp
as $function$
begin
  -- Fail closed: anything that cannot be proven is the standard class.
  if auth.uid() is null or p_user_id is distinct from auth.uid() or p_workspace_id is null
     or not public.is_workspace_member(p_workspace_id) then
    return 0;
  end if;
  if public.is_admin() then return 30; end if;
  if public.has_plan_feature(p_user_id, p_workspace_id, 'higher_processing_priority') then return 20; end if;
  if public.has_plan_feature(p_user_id, p_workspace_id, 'priority_processing') then return 10; end if;
  return 0;
end;
$function$;

create or replace function public.set_processing_job_priority_class(p_job_id uuid)
returns smallint
language plpgsql
security definer
set search_path to public, pg_temp
as $function$
declare
  job_workspace uuid;
  resolved smallint;
begin
  if auth.uid() is null then
    raise exception 'processing_access_denied' using errcode = '42501';
  end if;
  select workspace_id into job_workspace from public.processing_jobs where id = p_job_id;
  if job_workspace is null or not public.is_workspace_member(job_workspace) then
    raise exception 'processing_access_denied' using errcode = '42501';
  end if;
  resolved := public.resolve_processing_priority_class(auth.uid(), job_workspace);
  -- Never touch a job a worker currently owns or one that already finished.
  update public.processing_jobs
  set priority_class = resolved
  where id = p_job_id and status not in ('processing', 'completed') and priority_class is distinct from resolved;
  return resolved;
end;
$function$;

revoke all on function public.resolve_processing_priority_class(uuid, uuid) from public, anon;
grant execute on function public.resolve_processing_priority_class(uuid, uuid) to authenticated, service_role;
revoke all on function public.set_processing_job_priority_class(uuid) from public, anon;
grant execute on function public.set_processing_job_priority_class(uuid) to authenticated, service_role;

-- Weighted, starvation-free claim scheduler. It runs under the same advisory lock as the legacy
-- boolean gate so both can coexist during a rolling deploy.
--
--  * capacity       : at most p_max_active live leases in total.
--  * lane caps      : standard jobs hold at most max-1 slots (a slot stays free for paid work) and,
--                     while a standard job is waiting, paid jobs hold at most max-1 (so standard work
--                     always makes progress). With a single slot there is no reservation to make.
--  * workspace cap  : one workspace holds at most p_workspace_cap leases while another workspace waits.
--  * ordering       : a job defers only to strictly higher-scored waiting jobs that could really take a
--                     slot. Score = class, promoted by 10 for every 10 minutes queued (never above 20),
--                     so a waiting standard job eventually ties with Pro/Firm work and is never starved.
-- p_fallback_class is used only for jobs queued before this migration, which have no stored class.
create or replace function public.claim_processing_job_gated(
  p_job_id uuid, p_worker_id text, p_fallback_class integer, p_max_active integer, p_workspace_cap integer)
returns jsonb
language plpgsql
security definer
set search_path to public, pg_temp
as $function$
declare
  slots integer := greatest(coalesce(p_max_active, 2), 1);
  ws_cap integer := greatest(coalesce(p_workspace_cap, 1), 1);
  me public.processing_jobs;
  my_class integer;
  my_score integer;
  my_paid boolean;
  active integer;
  active_paid integer;
  active_standard integer;
  ws_active integer;
  free_slots integer;
  higher_waiting integer;
  standard_waiting boolean;
  other_ws_waiting boolean;
  blocked_paid boolean;
  blocked_standard boolean;
  j public.processing_jobs;
begin
  perform pg_advisory_xact_lock(727001);
  select * into me from public.processing_jobs where id = p_job_id;
  if not found then return null; end if;

  my_class := coalesce(me.priority_class, case when coalesce(p_fallback_class, 0) >= 10 then 10 else 0 end);
  my_paid := my_class >= 10;
  my_score := greatest(my_class, least(20, my_class + 10 * floor(greatest(extract(epoch from now() - me.updated_at), 0) / 600)::integer));

  select count(*),
         count(*) filter (where coalesce(priority_class, 0) >= 10),
         count(*) filter (where coalesce(priority_class, 0) < 10),
         count(*) filter (where workspace_id = me.workspace_id)
    into active, active_paid, active_standard, ws_active
  from public.processing_jobs
  where status = 'processing' and lease_until > now() and id <> p_job_id;

  if active >= slots then
    return jsonb_build_object('busy', true, 'reason', 'capacity', 'priority_class', my_class);
  end if;
  free_slots := slots - active;

  blocked_standard := active_standard >= greatest(slots - 1, 1);
  if not my_paid and blocked_standard then
    return jsonb_build_object('busy', true, 'reason', 'standard_lane_full', 'priority_class', my_class);
  end if;

  select coalesce(bool_or(coalesce(w.priority_class, 0) < 10), false),
         coalesce(bool_or(w.workspace_id is distinct from me.workspace_id), false)
    into standard_waiting, other_ws_waiting
  from public.processing_jobs w
  where w.status = 'queued' and w.id <> p_job_id
    and (w.next_attempt_at is null or w.next_attempt_at <= now())
    and w.updated_at > now() - interval '30 minutes';

  if my_paid and slots > 1 and standard_waiting and active_paid >= slots - 1 then
    return jsonb_build_object('busy', true, 'reason', 'standard_reserve', 'priority_class', my_class);
  end if;

  if ws_active >= ws_cap and other_ws_waiting then
    return jsonb_build_object('busy', true, 'reason', 'workspace_cap', 'priority_class', my_class);
  end if;

  -- Paid work is blocked by the standard reserve whenever any standard job (including this one) waits.
  blocked_paid := slots > 1 and active_paid >= slots - 1 and (standard_waiting or not my_paid);
  select count(*) into higher_waiting
  from public.processing_jobs w
  left join (
    select workspace_id, count(*) n from public.processing_jobs
    where status = 'processing' and lease_until > now() and id <> p_job_id group by workspace_id
  ) a on a.workspace_id = w.workspace_id
  where w.status = 'queued' and w.id <> p_job_id
    and (w.next_attempt_at is null or w.next_attempt_at <= now())
    and w.updated_at > now() - interval '30 minutes'
    and greatest(coalesce(w.priority_class, 0), least(20, coalesce(w.priority_class, 0)
          + 10 * floor(greatest(extract(epoch from now() - w.updated_at), 0) / 600)::integer)) > my_score
    and not (coalesce(w.priority_class, 0) >= 10 and blocked_paid)
    and not (coalesce(w.priority_class, 0) < 10 and blocked_standard)
    and not (coalesce(a.n, 0) >= ws_cap and w.workspace_id is distinct from me.workspace_id);
  if higher_waiting >= free_slots then
    return jsonb_build_object('busy', true, 'reason', 'higher_priority_waiting', 'priority_class', my_class);
  end if;

  j := public.claim_processing_job(p_job_id, p_worker_id);
  if j.id is null then return null; end if;
  return to_jsonb(j);
end;
$function$;

revoke all on function public.claim_processing_job_gated(uuid, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_processing_job_gated(uuid, text, integer, integer, integer) to service_role;
comment on function public.claim_processing_job_gated(uuid, text, boolean, integer) is
  'Deprecated boolean gate kept for rolling deploys. Use claim_processing_job_gated(uuid,text,integer,integer,integer).';

-- ---------------------------------------------------------------------------
-- 3. CA review queue: keyset order index.
-- ---------------------------------------------------------------------------
create index if not exists transactions_review_queue_idx
  on public.transactions (workspace_id, transaction_date desc, statement_sequence desc nulls last, id desc)
  where review_required;

-- ---------------------------------------------------------------------------
-- 4. Invoice register: no hard ceiling, server-side filtering, paging and aggregate summary.
-- ---------------------------------------------------------------------------
create index if not exists ca_invoices_register_idx
  on public.ca_invoices (workspace_id, client_id, created_at desc, id);
create index if not exists ca_invoice_matches_invoice_idx
  on public.ca_invoice_matches (invoice_id);

create or replace function public.create_ca_invoice(
  p_workspace uuid, p_client uuid, p_number text, p_counterparty text,
  p_date date, p_due date, p_amount numeric, p_currency text, p_direction text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null or not public.is_ca_workspace_manager(p_workspace) then
    raise exception 'invoice_access_denied';
  end if;
  if p_number is null or length(btrim(p_number)) not between 1 and 100
     or p_counterparty is null or length(btrim(p_counterparty)) not between 1 and 180
     or p_date is null or p_date < date '2000-01-01'
     or p_date > (current_date + 366)
     or (p_due is not null and p_due < p_date)
     or p_currency is null or p_currency !~ '^[A-Z]{3}$'
     or p_direction is null or p_direction not in ('receivable', 'payable')
     or p_amount is null or p_amount <= 0 or p_amount > 100000000000000
     or p_amount <> round(p_amount, 4) then
    raise exception 'invoice_invalid_details';
  end if;
  perform 1 from public.workspaces w
   where w.id = p_workspace and w.workspace_type = 'ca' and w.deleted_at is null
   for share;
  if not found or not exists (
    select 1 from public.ca_clients c
     where c.id = p_client and c.workspace_id = p_workspace and c.status = 'active'
  ) then
    raise exception 'invoice_client_unavailable';
  end if;
  insert into public.ca_invoices(
    workspace_id, client_id, invoice_number, counterparty, invoice_date, due_date,
    amount, currency, direction, created_by
  ) values (
    p_workspace, p_client, btrim(p_number), btrim(p_counterparty), p_date, p_due,
    p_amount, p_currency, p_direction, (select auth.uid())
  ) returning id into v_id;
  insert into public.audit_logs(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_workspace, (select auth.uid()), 'ca_invoice_created', 'ca_invoice', v_id,
    jsonb_build_object('source', 'manual_invoice_register'));
  return v_id;
exception when unique_violation then
  raise exception 'invoice_duplicate_number';
end; $$;
revoke all on function public.create_ca_invoice(uuid, uuid, text, text, date, date, numeric, text, text) from public, anon;
grant execute on function public.create_ca_invoice(uuid, uuid, text, text, date, date, numeric, text, text) to authenticated;

-- Aging status mirrors lib/ca-invoice-aging.ts: matched / overdue / due_soon (within 7 days) / unmatched.
create or replace function public.get_ca_invoice_register_page(
  p_workspace uuid, p_client uuid default null, p_status text default 'all',
  p_from date default null, p_to date default null, p_search text default null,
  p_limit integer default 50, p_offset integer default 0, p_today date default null)
returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  v_today date := coalesce(p_today, current_date);
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(left(lower(btrim(coalesce(p_search, ''))), 180), '');
  result jsonb;
begin
  if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true then
    raise exception 'invoice_access_denied';
  end if;
  if p_status is null or p_status not in ('all', 'matched', 'overdue', 'due_soon', 'unmatched')
     or (p_from is not null and p_to is not null and p_from > p_to) then
    raise exception 'invoice_invalid_filter';
  end if;
  if p_client is not null and not exists (
    select 1 from public.ca_clients c where c.id = p_client and c.workspace_id = p_workspace
  ) then
    raise exception 'invoice_client_unavailable';
  end if;

  with base as (
    select i.id, i.client_id, i.invoice_number, i.counterparty, i.invoice_date, i.due_date, i.amount,
           i.currency, i.direction, i.created_at,
           i.amount - coalesce((select sum(m.allocation_amount) from public.ca_invoice_matches m where m.invoice_id = i.id), 0) as outstanding
    from public.ca_invoices i
    where i.workspace_id = p_workspace
      and (p_client is null or i.client_id = p_client)
      and (p_from is null or i.invoice_date >= p_from)
      and (p_to is null or i.invoice_date <= p_to)
      and (v_search is null or position(v_search in lower(i.counterparty)) > 0 or position(v_search in lower(i.invoice_number)) > 0)
  ), classified as (
    select b.*,
      case when b.outstanding <= 0 then 'matched'
           when b.due_date is null then 'unmatched'
           when b.due_date < v_today then 'overdue'
           when b.due_date <= v_today + 7 then 'due_soon'
           else 'unmatched' end as aging_status
    from base b
  ), filtered as (
    select * from classified where p_status = 'all' or aging_status = p_status
  ), page_rows as (
    select * from filtered order by created_at desc, id limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'invoices', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'client_id', r.client_id, 'invoice_number', r.invoice_number, 'counterparty', r.counterparty,
        'invoice_date', r.invoice_date, 'due_date', r.due_date, 'amount', r.amount::text, 'currency', r.currency,
        'direction', r.direction, 'created_at', r.created_at, 'outstanding_amount', r.outstanding::text,
        'aging_status', r.aging_status) order by r.created_at desc, r.id) from page_rows r), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object(
        'invoice_id', m.invoice_id, 'transaction_id', m.transaction_id, 'matched_at', m.matched_at,
        'allocation_amount', m.allocation_amount::text,
        'transactions', jsonb_build_object('transaction_date', t.transaction_date, 'merchant_name', t.merchant_name,
          'description', t.description, 'amount', t.amount::text, 'currency', t.currency, 'direction', t.direction))
        order by m.matched_at, m.invoice_id, m.transaction_id)
      from public.ca_invoice_matches m
      join page_rows r on r.id = m.invoice_id
      join public.transactions t on t.id = m.transaction_id and t.workspace_id = p_workspace
      where m.workspace_id = p_workspace), '[]'::jsonb),
    'total', (select count(*) from filtered),
    'offset', v_offset,
    'page_size', v_limit,
    'summary', jsonb_build_object(
      'registered', (select count(*) from classified),
      'matched', (select count(*) from classified where aging_status = 'matched'),
      'overdue', (select count(*) from classified where aging_status = 'overdue'),
      'due_soon', (select count(*) from classified where aging_status = 'due_soon'),
      'unmatched', (select count(*) from classified where aging_status = 'unmatched'),
      'outstanding', coalesce((select jsonb_agg(jsonb_build_object(
          'currency', s.currency, 'direction', s.direction, 'count', s.n, 'amount', s.total::text) order by s.currency, s.direction)
        from (select currency, direction, count(*) n, sum(outstanding) total from classified where outstanding > 0 group by currency, direction) s), '[]'::jsonb))
  ) into result;
  return result;
end; $$;
revoke all on function public.get_ca_invoice_register_page(uuid, uuid, text, date, date, text, integer, integer, date) from public, anon;
grant execute on function public.get_ca_invoice_register_page(uuid, uuid, text, date, date, text, integer, integer, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Client workspace aggregates: exact per-document date bounds and exact financial-year totals.
-- ---------------------------------------------------------------------------
create or replace function public.get_ca_client_document_bounds(p_workspace uuid, p_client uuid)
returns table(document_id uuid, min_date date, max_date date, row_count bigint)
language plpgsql stable set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_workspace_member(p_workspace) then
    raise exception 'workspace_access_denied';
  end if;
  return query
    select t.document_id, min(t.transaction_date), max(t.transaction_date), count(*)
    from public.transactions t
    join public.client_documents cd on cd.document_id = t.document_id and cd.client_id = p_client
    join public.ca_clients c on c.id = cd.client_id and c.workspace_id = p_workspace
    where t.workspace_id = p_workspace and t.transaction_date is not null
    group by t.document_id;
end; $$;
revoke all on function public.get_ca_client_document_bounds(uuid, uuid) from public, anon;
grant execute on function public.get_ca_client_document_bounds(uuid, uuid) to authenticated;

create or replace function public.get_ca_client_ledger_summary(p_workspace uuid, p_client uuid, p_from date, p_to date)
returns jsonb
language plpgsql stable set search_path = ''
as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.is_workspace_member(p_workspace) then
    raise exception 'workspace_access_denied';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'ledger_summary_invalid_range';
  end if;
  with scoped as (
    select t.id, t.amount, t.currency, t.direction
    from public.transactions t
    join public.client_documents cd on cd.document_id = t.document_id and cd.client_id = p_client
    join public.ca_clients c on c.id = cd.client_id and c.workspace_id = p_workspace
    where t.workspace_id = p_workspace and t.transaction_date between p_from and p_to
  )
  select jsonb_build_object(
    'total', (select count(*) from scoped),
    'mapped', (select count(*) from scoped s where exists (
        select 1 from public.ca_transaction_tally_overrides o
        where o.workspace_id = p_workspace and o.client_id = p_client and o.transaction_id = s.id and o.ledger_account is not null)),
    'by_currency', coalesce((select jsonb_agg(jsonb_build_object(
        'currency', x.currency, 'count', x.n,
        'credits', x.credits::text, 'debits', x.debits::text) order by x.currency)
      from (select currency, count(*) n,
                   coalesce(sum(amount) filter (where direction = 'credit'), 0) credits,
                   coalesce(sum(amount) filter (where direction <> 'credit'), 0) debits
            from scoped group by currency) x), '[]'::jsonb)
  ) into result;
  return result;
end; $$;
revoke all on function public.get_ca_client_ledger_summary(uuid, uuid, date, date) from public, anon;
grant execute on function public.get_ca_client_ledger_summary(uuid, uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. CA rules: one atomic apply that reports exact matched / updated / conflict counts.
--    apply_ca_rule_to_unreviewed keeps its integer contract as a wrapper so there is one implementation.
-- ---------------------------------------------------------------------------
create or replace function public.apply_ca_rule_to_unreviewed_counts(
  p_workspace_id uuid, p_rule_id uuid, p_client_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.ca_rules%rowtype;
  updated integer := 0;
  override_count integer := 0;
  matched_count integer := 0;
  conflict_count integer := 0;
  category_kind text;
begin
  if auth.uid() is null
     or public.is_ca_workspace_manager(p_workspace_id) is distinct from true
     or public.has_plan_feature(auth.uid(), p_workspace_id, 'custom_rules') is distinct from true then
    raise exception 'rule_access_denied';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_workspace_id::text, 915));
  select * into r from public.ca_rules where id = p_rule_id and workspace_id = p_workspace_id and enabled for share;
  if r.id is null then raise exception 'rule_unavailable'; end if;

  if p_client_id is not null and not exists (
    select 1 from public.ca_clients where id = p_client_id and workspace_id = p_workspace_id
  ) then
    raise exception 'rule_client_unavailable';
  end if;

  select kind::text into category_kind
  from public.categories
  where id = r.category_id and (workspace_id is null or workspace_id = p_workspace_id);

  with matches as (
    select t.id, cd.client_id,
      (select count(*) from public.ca_rules x
        where x.workspace_id = p_workspace_id and x.enabled
          and position(lower(trim(x.pattern)) in lower(coalesce(t.merchant_raw, t.description, ''))) > 0) as rule_hits
    from public.transactions t
    join public.documents d on d.id = t.document_id
    left join public.client_documents cd on cd.document_id = d.id
    where t.workspace_id = p_workspace_id
      and d.status = 'completed'
      and (p_client_id is null or cd.client_id = p_client_id)
      and (
        t.review_required
        or t.review_status = 'unreviewed'
        or (
          (r.ledger_account is not null or r.voucher_type_override is not null)
          and cd.client_id is not null
          and not exists (
            select 1 from public.ca_transaction_tally_overrides o
            where o.client_id = cd.client_id and o.transaction_id = t.id
          )
        )
      )
      and not exists (select 1 from public.document_review_signoffs s where s.document_id = d.id and s.reopened_at is null)
      and not exists (
        select 1 from public.review_periods p
        where p.workspace_id = p_workspace_id
          and t.transaction_date between p.period_start and p.period_end
          and p.reopened_at is null
          and cd.client_id = p.client_id
      )
      and position(lower(trim(r.pattern)) in lower(coalesce(t.merchant_raw, t.description, ''))) > 0
      and (
        r.ledger_account is not null
        or r.voucher_type_override is not null
        or (r.merchant_name is not null and coalesce(t.merchant_name_source, '') not in ('manual', 'merchant_memory'))
        or (category_kind is not null and t.category_source is distinct from 'manual'
            and (category_kind = 'transfer' or (category_kind = 'income' and t.direction = 'credit') or (category_kind = 'expense' and t.direction = 'debit')))
      )
    order by t.id
    limit 10000
  ),
  candidates as (
    -- Another enabled rule also matching makes the result ambiguous: those rows stay untouched.
    select id, client_id from matches where rule_hits = 1
  ),
  inserted_overrides as (
    insert into public.ca_transaction_tally_overrides (client_id, transaction_id, workspace_id, ledger_account, voucher_type_override, updated_by)
    select c.client_id, c.id, p_workspace_id, r.ledger_account, r.voucher_type_override, auth.uid()
    from candidates c
    where c.client_id is not null
      and (r.ledger_account is not null or r.voucher_type_override is not null)
    on conflict (client_id, transaction_id) do nothing
    returning transaction_id
  ),
  updated_tx as (
    update public.transactions t
    set
      merchant_name = case
        when r.merchant_name is not null and coalesce(t.merchant_name_source, '') not in ('manual', 'merchant_memory') then r.merchant_name
        else t.merchant_name end,
      merchant_name_source = case
        when r.merchant_name is not null and coalesce(t.merchant_name_source, '') not in ('manual', 'merchant_memory') then 'workspace_rule'
        else t.merchant_name_source end,
      merchant_name_confidence = case
        when r.merchant_name is not null and coalesce(t.merchant_name_source, '') not in ('manual', 'merchant_memory') then null
        else t.merchant_name_confidence end,
      merchant_name_incomplete = case
        when r.merchant_name is not null and coalesce(t.merchant_name_source, '') not in ('manual', 'merchant_memory') then false
        else t.merchant_name_incomplete end,
      category_id = case
        when category_kind is not null and t.category_source is distinct from 'manual'
             and (category_kind = 'transfer' or (category_kind = 'income' and t.direction = 'credit') or (category_kind = 'expense' and t.direction = 'debit'))
          then r.category_id
        else t.category_id end,
      category_source = case
        when category_kind is not null and t.category_source is distinct from 'manual'
             and (category_kind = 'transfer' or (category_kind = 'income' and t.direction = 'credit') or (category_kind = 'expense' and t.direction = 'debit'))
          then 'workspace_rule'
        else t.category_source end,
      category_review_required = case
        when category_kind is not null and t.category_source is distinct from 'manual'
             and (category_kind = 'transfer' or (category_kind = 'income' and t.direction = 'credit') or (category_kind = 'expense' and t.direction = 'debit'))
          then true
        else t.category_review_required end,
      ca_voucher_type = case
        when r.voucher_type_override in ('Payment', 'Receipt', 'Contra') then r.voucher_type_override
        else t.ca_voucher_type end,
      voucher_type = case
        when r.voucher_type_override in ('Payment', 'Receipt', 'Contra') and t.exported_at is null then r.voucher_type_override
        else t.voucher_type end,
      review_status = case
        when r.ledger_account is not null and t.review_status = 'unreviewed' then 'categorized'
        else t.review_status end,
      review_required = case
        when r.ledger_account is not null and t.review_required then t.review_required
        else true end
    from candidates c
    where t.id = c.id
    returning t.id
  )
  select
    (select count(*) from updated_tx),
    (select count(*) from inserted_overrides),
    (select count(*) from matches),
    (select count(*) from matches where rule_hits > 1)
  into updated, override_count, matched_count, conflict_count;

  updated := greatest(updated, override_count);

  insert into public.audit_logs(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_workspace_id, auth.uid(), 'ca_rule_applied', 'ca_rule', p_rule_id,
    jsonb_build_object('client_id', p_client_id, 'updated_count', updated, 'matched_count', matched_count, 'conflict_count', conflict_count));

  return jsonb_build_object('updated', updated, 'matched', matched_count, 'conflicts', conflict_count, 'truncated', matched_count >= 10000);
end;
$function$;

revoke all on function public.apply_ca_rule_to_unreviewed_counts(uuid, uuid, uuid) from public, anon;
grant execute on function public.apply_ca_rule_to_unreviewed_counts(uuid, uuid, uuid) to authenticated;

create or replace function public.apply_ca_rule_to_unreviewed(
  p_workspace_id uuid, p_rule_id uuid, p_client_id uuid default null)
returns integer
language sql
security definer
set search_path to ''
as $function$
  select (public.apply_ca_rule_to_unreviewed_counts(p_workspace_id, p_rule_id, p_client_id)->>'updated')::integer;
$function$;

revoke all on function public.apply_ca_rule_to_unreviewed(uuid, uuid, uuid) from public, anon;
grant execute on function public.apply_ca_rule_to_unreviewed(uuid, uuid, uuid) to authenticated;
