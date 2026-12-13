alter table public.transactions
  add column if not exists contra_pair_id uuid;

create index if not exists transactions_contra_pair_idx
  on public.transactions (contra_pair_id)
  where contra_pair_id is not null;

update public.transactions
set contra_pair_id = least(id, paired_transaction_id)
where paired_transaction_id is not null
  and contra_pair_id is null;

create or replace function public.set_transaction_allocations(p_transaction uuid, p_allocations jsonb)
returns void
language plpgsql
security definer
set search_path = 'public'
as $function$
declare
  t public.transactions%rowtype;
  v_total numeric;
  v_part jsonb;
  v_position integer := 0;
  v_parent_dr_cr text;
  v_line_dr_cr text;
begin
  select * into t from public.transactions where id = p_transaction;
  if t.id is null or not public.can_manage_financial_workspace(t.workspace_id) then
    raise exception 'transaction_access_denied';
  end if;
  perform public.assert_financial_document_unlocked(t.document_id, t.transaction_date);
  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array' or jsonb_array_length(p_allocations) > 30 or jsonb_array_length(p_allocations) = 1 then
    raise exception 'invalid_allocations';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_allocations) allocation
    where nullif(btrim(allocation->>'ledger_account'), '') is not null
  ) then
    if not exists (
      select 1 from public.workspaces w
      where w.id = t.workspace_id and w.workspace_type = 'ca'
    ) or (
      not public.has_plan_feature(auth.uid(), t.workspace_id, 'ledger_mapping')
      and not public.has_plan_feature(auth.uid(), t.workspace_id, 'ca_split_vouchers')
    ) then
      raise exception 'ledger_mapping_plan_required' using errcode = '42501';
    end if;
  end if;

  v_parent_dr_cr := case when t.direction = 'debit' then 'Dr' else 'Cr' end;
  v_total := 0;
  for v_part in select value from jsonb_array_elements(p_allocations) loop
    if jsonb_typeof(v_part) <> 'object'
      or length(trim(coalesce(v_part->>'label', ''))) not between 1 and 160
      or coalesce(v_part->>'amount', '') !~ '^[0-9]{1,15}(\.[0-9]{1,4})?$'
      or (v_part->>'amount')::numeric <= 0
      or (v_part->>'ledger_account' is not null and length(trim(v_part->>'ledger_account')) not between 1 and 160)
      or (nullif(trim(coalesce(v_part->>'dr_cr', '')), '') is not null and trim(v_part->>'dr_cr') not in ('Dr', 'Cr'))
    then
      raise exception 'invalid_allocations';
    end if;
    v_line_dr_cr := coalesce(nullif(trim(v_part->>'dr_cr'), ''), v_parent_dr_cr);
    v_total := v_total + case when v_line_dr_cr = v_parent_dr_cr then (v_part->>'amount')::numeric else -(v_part->>'amount')::numeric end;
  end loop;

  if jsonb_array_length(p_allocations) > 0 and v_total <> t.amount then
    raise exception 'allocation_total_mismatch';
  end if;

  delete from public.transaction_allocations where transaction_id = t.id;
  for v_part in select value from jsonb_array_elements(p_allocations) loop
    v_position := v_position + 1;
    insert into public.transaction_allocations (
      transaction_id, workspace_id, position, label, amount, ledger_account,
      tally_group, dr_cr, bill_ref, narration_suffix, sort_order, created_by
    ) values (
      t.id,
      t.workspace_id,
      v_position,
      trim(v_part->>'label'),
      (v_part->>'amount')::numeric,
      nullif(trim(v_part->>'ledger_account'), ''),
      nullif(trim(v_part->>'tally_group'), ''),
      nullif(trim(v_part->>'dr_cr'), ''),
      nullif(trim(v_part->>'bill_ref'), ''),
      nullif(trim(v_part->>'narration_suffix'), ''),
      coalesce(nullif(v_part->>'sort_order', '')::integer, v_position),
      auth.uid()
    );
  end loop;

  insert into public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id, metadata)
  values (t.workspace_id, auth.uid(), 'transaction.allocations_saved', 'transaction', t.id, jsonb_build_object('count', v_position));
end;
$function$;

create or replace function public.confirm_ca_invoice_allocation(p_workspace uuid, p_invoice uuid, p_transaction uuid, p_amount text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare
  inv public.ca_invoices%rowtype;
  tx public.transactions%rowtype;
  allocation numeric;
  invoice_allocated numeric;
  transaction_allocated numeric;
begin
  if auth.uid() is null or public.is_ca_workspace_manager(p_workspace) is distinct from true then
    raise exception 'invoice_access_denied';
  end if;
  if p_amount is null or p_amount !~ '^[0-9]{1,16}([.][0-9]{1,4})?$' then
    raise exception 'invoice_invalid_allocation';
  end if;
  allocation := p_amount::numeric;
  if allocation <= 0 then
    raise exception 'invoice_invalid_allocation';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_workspace::text, 1627));
  select * into inv from public.ca_invoices where id = p_invoice and workspace_id = p_workspace for update;
  if not found then
    raise exception 'invoice_access_denied';
  end if;
  select * into tx from public.transactions where id = p_transaction and workspace_id = p_workspace for update;
  if not found or tx.currency::text is distinct from inv.currency
    or tx.direction::text is distinct from (case inv.direction when 'receivable' then 'credit' else 'debit' end)
    or not exists(
      select 1 from public.client_documents cd
      join public.documents d on d.id = cd.document_id
      where d.id = tx.document_id and d.workspace_id = p_workspace and d.status = 'completed' and cd.client_id = inv.client_id
    )
    or not exists(
      select 1 from public.ca_clients c
      where c.id = inv.client_id and c.workspace_id = p_workspace and c.status = 'active'
    )
  then
    raise exception 'invoice_match_mismatch';
  end if;
  perform public.assert_financial_document_unlocked(tx.document_id);
  if exists(select 1 from public.ca_invoice_matches where invoice_id = p_invoice and transaction_id = p_transaction) then
    raise exception 'invoice_already_matched';
  end if;
  select coalesce(sum(allocation_amount), 0) into invoice_allocated from public.ca_invoice_matches where invoice_id = p_invoice;
  select coalesce(sum(allocation_amount), 0) into transaction_allocated from public.ca_invoice_matches where transaction_id = p_transaction;
  if invoice_allocated >= inv.amount or transaction_allocated >= tx.amount then
    raise exception 'invoice_already_matched';
  end if;
  if allocation > inv.amount - invoice_allocated or allocation > tx.amount - transaction_allocated then
    raise exception 'invoice_allocation_exceeds_available';
  end if;
  if (select count(*) from public.ca_invoice_matches where invoice_id = p_invoice) >= 100
    or (select count(*) from public.ca_invoice_matches where transaction_id = p_transaction) >= 100
  then
    raise exception 'invoice_allocation_limit';
  end if;
  insert into public.ca_invoice_matches(invoice_id, workspace_id, transaction_id, matched_by, allocation_amount)
  values(inv.id, p_workspace, tx.id, auth.uid(), allocation);
  insert into public.audit_logs(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  values(p_workspace, auth.uid(), 'ca_invoice_allocation_confirmed', 'ca_invoice', inv.id, jsonb_build_object('transaction_id', tx.id, 'amount', allocation::text));
  return true;
end;
$$;

create or replace function public.export_tally_statement_snapshot(p_document_id uuid, p_client_id uuid)
returns jsonb
language plpgsql
stable
set search_path to ''
as $$
declare
  v_workspace uuid;
  v_doc_bank_ledger text;
  result jsonb;
begin
  select d.workspace_id, doc_acc.tally_ledger_name
  into v_workspace, v_doc_bank_ledger
  from public.documents d
  join public.client_documents cd on cd.document_id = d.id
  join public.ca_clients c on c.id = cd.client_id and c.workspace_id = d.workspace_id
  left join public.ca_client_bank_accounts doc_acc on doc_acc.id = d.bank_account_id and doc_acc.workspace_id = d.workspace_id
  where d.id = p_document_id and d.status = 'completed' and c.id = p_client_id
    and coalesce(d.statement_metadata->>'review_pending_count', '0') = '0';

  if (select auth.uid()) is null or v_workspace is null
    or public.is_ca_workspace_manager(v_workspace) is distinct from true
    or public.has_plan_feature(auth.uid(), v_workspace, 'tally_compatible_exports') is distinct from true
  then
    raise exception 'export_access_denied';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id,
    'transaction_date', t.transaction_date,
    'amount', t.amount::text,
    'direction', t.direction,
    'currency', t.currency,
    'merchant_raw', t.merchant_raw,
    'merchant_name', t.merchant_name,
    'description', t.description,
    'manual_description', t.manual_description,
    'transaction_label', t.transaction_label,
    'semantic_model', t.semantic_model,
    'semantic_counterparty', t.semantic_counterparty,
    'transaction_type', t.transaction_type,
    'ledger_account', coalesce(
      o.ledger_account,
      r.ledger_account,
      cl.ledger_account,
      case when exists(
        select 1 from public.ca_tally_profiles p, jsonb_array_elements(p.ledgers) x
        where p.client_id = p_client_id and x->>'name' = i.counterparty
      ) then i.counterparty end,
      l.ledger_account,
      i.counterparty
    ),
    'voucher_type_override', coalesce(o.voucher_type_override, r.voucher_type_override, case when t.voucher_type in ('Payment', 'Receipt', 'Contra') then t.voucher_type else null end),
    'review_required', t.review_required,
    'category_review_required', t.category_review_required,
    'merchant_name_incomplete', t.merchant_name_incomplete,
    'bank_reference', t.bank_reference,
    'payment_rail', t.payment_rail,
    'contra_pair_id', coalesce(t.contra_pair_id, case when t.paired_transaction_id is not null then least(t.id, t.paired_transaction_id) else null end),
    'paired_transaction_id', t.paired_transaction_id,
    'is_contra_secondary', t.is_contra_secondary,
    'bank_ledger', v_doc_bank_ledger,
    'paired_bank_ledger', paired_leg.paired_bank_ledger,
    'exported_at', t.exported_at,
    'invoice_number', i.invoice_number,
    'invoice_counterparty', i.counterparty,
    'bill_allocations', coalesce((
      select jsonb_agg(jsonb_build_object('invoiceNumber', bi.invoice_number, 'ledger', bi.counterparty, 'amount', bm.allocation_amount::text) order by bi.invoice_number, bi.id)
      from public.ca_invoice_matches bm
      join public.ca_invoices bi on bi.id = bm.invoice_id and bi.workspace_id = v_workspace and bi.client_id = p_client_id
      where bm.transaction_id = t.id and bm.workspace_id = v_workspace
    ), '[]'::jsonb),
    'splits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'label', a.label,
        'amount', a.amount::text,
        'ledger_account', a.ledger_account,
        'dr_cr', a.dr_cr,
        'tally_group', a.tally_group,
        'bill_ref', a.bill_ref,
        'narration_suffix', a.narration_suffix
      ) order by a.position)
      from public.transaction_allocations a
      where a.transaction_id = t.id and a.workspace_id = v_workspace
    ), '[]'::jsonb)
  ) order by t.statement_sequence nulls last, t.id), '[]'::jsonb)
  into result
  from (
    select * from public.transactions
    where document_id = p_document_id and workspace_id = v_workspace
    order by statement_sequence nulls last, id
    limit 25001
  ) t
  left join public.ca_ledger_mappings l on l.workspace_id = t.workspace_id and l.category_id = t.category_id
  left join public.ca_transaction_tally_overrides o on o.workspace_id = t.workspace_id and o.client_id = p_client_id and o.transaction_id = t.id
  left join public.ca_client_ledger_mappings cl on cl.workspace_id = t.workspace_id and cl.client_id = p_client_id and cl.category_id = t.category_id
  left join lateral (
    select max(cr.ledger_account) ledger_account, max(cr.voucher_type_override) voucher_type_override
    from public.ca_rules cr
    where cr.workspace_id = t.workspace_id and cr.enabled
      and position(lower(trim(cr.pattern)) in lower(coalesce(t.merchant_raw, t.description, ''))) > 0
    having count(*) = 1
  ) r on true
  left join lateral (
    select min(bi.invoice_number) invoice_number, min(bi.counterparty) counterparty
    from public.ca_invoice_matches bm
    join public.ca_invoices bi on bi.id = bm.invoice_id and bi.workspace_id = v_workspace and bi.client_id = p_client_id
    where bm.transaction_id = t.id and bm.workspace_id = v_workspace
    having count(*) = 1
  ) i on true
  left join lateral (
    select pa.tally_ledger_name as paired_bank_ledger
    from public.transactions pt
    join public.documents pd on pd.id = pt.document_id and pd.workspace_id = v_workspace
    left join public.ca_client_bank_accounts pa on pa.id = pd.bank_account_id and pa.workspace_id = v_workspace
    where pt.workspace_id = v_workspace
      and pt.id <> t.id
      and (
        (t.contra_pair_id is not null and pt.contra_pair_id = t.contra_pair_id)
        or (t.paired_transaction_id is not null and pt.id = t.paired_transaction_id)
      )
    limit 1
  ) paired_leg on true;

  if jsonb_array_length(result) > 25000 then
    raise exception 'export_row_limit';
  end if;
  return result;
end;
$$;

create or replace function public.prepare_tally_statement_export(p_workspace uuid, p_client uuid, p_document uuid, p_format text, p_company text, p_bank text, p_suspense text, p_allow_unreviewed boolean)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_user uuid := auth.uid();
  v_profile record;
  v_data jsonb;
  v_export uuid;
  v_count integer;
  v_options jsonb;
begin
  if v_user is null or public.is_ca_workspace_manager(p_workspace) is distinct from true
    or public.has_plan_feature(v_user, p_workspace, 'tally_compatible_exports') is distinct from true
    or not exists(
      select 1 from public.documents d
      join public.client_documents cd on cd.document_id = d.id
      join public.ca_clients c on c.id = cd.client_id and c.workspace_id = d.workspace_id
      where d.id = p_document and d.workspace_id = p_workspace and d.status = 'completed'
        and c.id = p_client and c.status = 'active' and c.deletion_started_at is null
    )
  then
    raise exception 'export_access_denied';
  end if;
  if public.consume_api_quota('export') is distinct from true then
    raise exception 'api_rate_limited';
  end if;
  if p_format is null or p_format not in ('tally_xml', 'tally_xlsx') or p_allow_unreviewed is null
    or coalesce(length(trim(p_company)), 0) > 160
    or coalesce(length(trim(p_bank)), 0) not between 1 and 160
    or coalesce(length(trim(p_suspense)), 0) not between 1 and 160
    or trim(p_suspense) = trim(p_bank)
    or coalesce(p_company, '') ~ '[[:cntrl:]]'
    or p_bank ~ '[[:cntrl:]]'
    or p_suspense ~ '[[:cntrl:]]'
  then
    raise exception 'invalid_tally_export_options';
  end if;
  select * into v_profile from public.ca_tally_profiles where workspace_id = p_workspace and client_id = p_client;
  if coalesce(v_profile.enforce_company_name, false) is true
    and coalesce(trim(v_profile.company), '') <> ''
    and trim(v_profile.company) <> trim(coalesce(p_company, ''))
  then
    raise exception 'invalid_tally_export_options';
  end if;
  v_options := jsonb_build_object(
    'company', trim(coalesce(p_company, '')),
    'enforceCompanyName', coalesce(v_profile.enforce_company_name, false),
    'bankLedger', trim(p_bank),
    'suspenseLedger', trim(p_suspense),
    'allowUnreviewed', p_allow_unreviewed,
    'ledgers', coalesce(v_profile.ledgers, '[]'::jsonb)
  );
  v_data := public.export_tally_statement_snapshot(p_document, p_client);
  v_count := jsonb_array_length(v_data);
  if v_count is null or v_count not between 1 and 25000 then
    raise exception 'export_row_limit';
  end if;
  if octet_length(v_data::text) > 50000000 then
    raise exception 'export_row_limit';
  end if;
  insert into public.exports(workspace_id, requested_by, format, status, client_id, row_count, expires_at)
  values(p_workspace, v_user, p_format, 'queued', p_client, v_count, now() + interval '7 days')
  returning id into v_export;
  insert into public.export_snapshot_rows(export_id, ordinal, payload)
  select v_export, ordinal, jsonb_build_object('row', value) || case when ordinal = 1 then jsonb_build_object('options', v_options) else '{}'::jsonb end
  from jsonb_array_elements(v_data) with ordinality as r(value, ordinal);
  insert into public.audit_logs(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  values(p_workspace, v_user, 'statement.tally_export_queued', 'document', p_document, jsonb_build_object('format', p_format, 'count', v_count, 'export_id', v_export));
  return v_export;
end;
$$;
