-- Forward-only migration:
-- 1. Atomic Contra pairing RPC (`public.pair_ca_contra_transactions`) so both
--    debit and credit legs are validated and updated in a single transaction.
-- 2. Add optional `p_enforce_company_name boolean default null` parameter to
--    `public.save_ca_tally_profile`, dropping the old 6-arg overload to avoid
--    PostgREST signature ambiguity while preserving existing callers via COALESCE.
-- Note: `public.prepare_tally_statement_export` is intentionally unchanged;
-- out-of-FY `fyAction='warn'` requests remain protected by HTTP 409 before queueing.

create or replace function public.pair_ca_contra_transactions(
  p_workspace uuid,
  p_client uuid,
  p_debit_tx uuid,
  p_credit_tx uuid,
  p_contra_pair_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_debit public.transactions%rowtype;
  v_credit public.transactions%rowtype;
  v_pair_id uuid := coalesce(p_contra_pair_id, gen_random_uuid());
  v_first_id uuid;
  v_second_id uuid;
begin
  if v_user is null
    or public.is_ca_workspace_manager(p_workspace) is distinct from true
    or public.has_plan_feature(v_user, p_workspace, 'ca_contra_auto_pairing') is distinct from true
    or not exists (
      select 1 from public.ca_clients c
      where c.id = p_client
        and c.workspace_id = p_workspace
        and c.status = 'active'
        and c.deletion_started_at is null
    )
  then
    raise exception 'contra_pair_access_denied';
  end if;

  if p_debit_tx is null or p_credit_tx is null or p_debit_tx = p_credit_tx then
    raise exception 'contra_pair_invalid_transactions';
  end if;

  if p_contra_pair_id is not null and exists (
    select 1 from public.transactions
    where workspace_id = p_workspace and contra_pair_id = p_contra_pair_id
  ) then
    raise exception 'contra_pair_id_in_use';
  end if;

  -- Lock both rows in deterministic UUID order to avoid deadlocks.
  v_first_id := least(p_debit_tx, p_credit_tx);
  v_second_id := greatest(p_debit_tx, p_credit_tx);
  perform 1
  from public.transactions
  where workspace_id = p_workspace and id in (v_first_id, v_second_id)
  order by id
  for update;

  select t.* into v_debit
  from public.transactions t
  join public.documents d on d.id = t.document_id and d.workspace_id = p_workspace
  join public.client_documents cd on cd.document_id = d.id and cd.client_id = p_client
  where t.id = p_debit_tx and t.workspace_id = p_workspace;

  select t.* into v_credit
  from public.transactions t
  join public.documents d on d.id = t.document_id and d.workspace_id = p_workspace
  join public.client_documents cd on cd.document_id = d.id and cd.client_id = p_client
  where t.id = p_credit_tx and t.workspace_id = p_workspace;

  if v_debit.id is null or v_credit.id is null then
    raise exception 'contra_pair_access_denied';
  end if;

  if v_debit.document_id = v_credit.document_id then
    raise exception 'contra_pair_same_document';
  end if;

  if exists (
    select 1
    from public.documents d1
    join public.documents d2 on d2.id = v_credit.document_id and d2.workspace_id = p_workspace
    where d1.id = v_debit.document_id
      and d1.workspace_id = p_workspace
      and d1.bank_account_id is not null
      and d1.bank_account_id = d2.bank_account_id
  ) then
    raise exception 'contra_pair_same_account';
  end if;

  if v_debit.exported_at is not null or v_credit.exported_at is not null then
    raise exception 'contra_pair_already_exported';
  end if;

  if v_debit.paired_transaction_id is not null
    or v_credit.paired_transaction_id is not null
    or v_debit.contra_pair_id is not null
    or v_credit.contra_pair_id is not null
  then
    raise exception 'contra_pair_already_paired';
  end if;

  if v_debit.direction::text is distinct from 'debit'
    or v_credit.direction::text is distinct from 'credit'
  then
    raise exception 'contra_pair_direction_mismatch';
  end if;

  if v_debit.amount is null
    or v_credit.amount is null
    or abs(v_debit.amount) <= 0
    or abs(v_debit.amount) <> abs(v_credit.amount)
    or v_debit.currency::text is distinct from v_credit.currency::text
  then
    raise exception 'contra_pair_amount_mismatch';
  end if;

  update public.transactions
  set voucher_type = 'Contra',
      paired_transaction_id = v_credit.id,
      is_contra_secondary = false,
      contra_pair_id = v_pair_id
  where id = v_debit.id and workspace_id = p_workspace;

  update public.transactions
  set voucher_type = 'Contra',
      paired_transaction_id = v_debit.id,
      is_contra_secondary = true,
      contra_pair_id = v_pair_id
  where id = v_credit.id and workspace_id = p_workspace;

  return v_pair_id;
end;
$$;

revoke all on function public.pair_ca_contra_transactions(uuid, uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.pair_ca_contra_transactions(uuid, uuid, uuid, uuid, uuid) to authenticated, service_role;

-- Drop old 6-arg overload so PostgREST does not see an ambiguous function signature.
drop function if exists public.save_ca_tally_profile(uuid, uuid, text, text, text, jsonb);

create or replace function public.save_ca_tally_profile(
  p_workspace uuid,
  p_client uuid,
  p_company text,
  p_bank text,
  p_suspense text,
  p_ledgers jsonb,
  p_enforce_company_name boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
    or public.is_ca_workspace_manager(p_workspace) is distinct from true
    or public.has_plan_feature(auth.uid(), p_workspace, 'tally_compatible_exports') is distinct from true
    or not exists (select 1 from public.ca_clients where id = p_client and workspace_id = p_workspace)
  then
    raise exception 'tally_profile_access_denied';
  end if;

  if p_suspense is null
    or p_ledgers is null
    or length(trim(coalesce(p_company, ''))) > 160
    or length(trim(coalesce(p_bank, ''))) > 160
    or length(trim(p_suspense)) not between 1 and 160
    or (length(trim(coalesce(p_bank, ''))) > 0 and lower(trim(p_bank)) = lower(trim(p_suspense)))
    or jsonb_typeof(p_ledgers) <> 'array'
    or jsonb_array_length(p_ledgers) > 5000
    or octet_length(p_ledgers::text) > 750000
    or exists (
      select 1
      from jsonb_array_elements(p_ledgers) x
      where jsonb_typeof(x) <> 'object'
        or jsonb_typeof(x->'name') is distinct from 'string'
        or length(trim(x->>'name')) not between 1 and 160
        or (x->>'group' is not null and length(x->>'group') > 160)
    )
    or (select count(distinct lower(trim(x->>'name'))) from jsonb_array_elements(p_ledgers) x) <> jsonb_array_length(p_ledgers)
  then
    raise exception 'invalid_tally_profile';
  end if;

  insert into public.ca_tally_profiles (
    client_id, workspace_id, company, bank_ledger, suspense_ledger, ledgers, enforce_company_name, updated_at
  )
  values (
    p_client,
    p_workspace,
    trim(coalesce(p_company, '')),
    trim(coalesce(p_bank, '')),
    trim(p_suspense),
    p_ledgers,
    coalesce(p_enforce_company_name, false),
    now()
  )
  on conflict (client_id) do update
    set company = excluded.company,
        bank_ledger = excluded.bank_ledger,
        suspense_ledger = excluded.suspense_ledger,
        ledgers = excluded.ledgers,
        enforce_company_name = coalesce(p_enforce_company_name, public.ca_tally_profiles.enforce_company_name),
        updated_at = now();
end;
$$;

revoke all on function public.save_ca_tally_profile(uuid, uuid, text, text, text, jsonb, boolean) from public, anon;
grant execute on function public.save_ca_tally_profile(uuid, uuid, text, text, text, jsonb, boolean) to authenticated, service_role;

notify pgrst, 'reload schema';
