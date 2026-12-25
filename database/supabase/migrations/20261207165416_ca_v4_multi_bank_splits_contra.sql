-- Phase 1.1.2 & Phase 2: QA rule cleanup, multi-bank registry, split vouchers,
-- contra pairing, maker/reviewer roles, and CA feature tier entitlements.
-- Zero pricing, Razorpay plan ID, or quota changes.

-- 1. Purge leaked synthetic QA rules from non-test workspaces
delete from public.ca_rules
where (pattern like 'BANKVERTO_QA_RECEIPT_%' or name ilike '%Synthetic QA receipt%' or ledger_account ilike '%Synthetic QA receipt%');

-- 2. Optionalize Tally company name & decouple primary bank ledger on ca_tally_profiles
alter table public.ca_tally_profiles
  drop constraint if exists ca_tally_profiles_company_check,
  drop constraint if exists ca_tally_profiles_bank_ledger_check,
  drop constraint if exists ca_tally_profiles_check;

alter table public.ca_tally_profiles
  add column if not exists enforce_company_name boolean not null default false,
  add column if not exists tax_defaults jsonb not null default '{}'::jsonb;

alter table public.ca_tally_profiles
  add constraint ca_tally_profiles_company_len_check check (length(trim(company)) <= 160),
  add constraint ca_tally_profiles_bank_ledger_len_check check (length(trim(bank_ledger)) <= 160);

create or replace function public.save_ca_tally_profile(
  p_workspace uuid,
  p_client uuid,
  p_company text,
  p_bank text,
  p_suspense text,
  p_ledgers jsonb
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

  insert into public.ca_tally_profiles (client_id, workspace_id, company, bank_ledger, suspense_ledger, ledgers, updated_at)
  values (p_client, p_workspace, trim(coalesce(p_company, '')), trim(coalesce(p_bank, '')), trim(p_suspense), p_ledgers, now())
  on conflict (client_id) do update
    set company = excluded.company,
        bank_ledger = excluded.bank_ledger,
        suspense_ledger = excluded.suspense_ledger,
        ledgers = excluded.ledgers,
        updated_at = now();
end;
$$;

revoke all on function public.save_ca_tally_profile(uuid, uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.save_ca_tally_profile(uuid, uuid, text, text, text, jsonb) to authenticated;

-- 3. Multi-bank account registry (ca_client_bank_accounts)
create table if not exists public.ca_client_bank_accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  client_id uuid not null references public.ca_clients(id) on delete cascade,
  bank_name text not null check (length(trim(bank_name)) between 1 and 160),
  account_number_last4 text check (account_number_last4 is null or length(trim(account_number_last4)) <= 16),
  ifsc_code text check (ifsc_code is null or length(trim(ifsc_code)) <= 20),
  account_type text not null default 'current' check (account_type in ('current', 'savings', 'od_cc', 'escrow')),
  tally_ledger_name text not null check (length(trim(tally_ledger_name)) between 1 and 160),
  tally_group text not null default 'Bank Accounts' check (length(trim(tally_group)) between 1 and 160),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  opening_balance numeric(18, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ca_client_bank_accounts_ws_client_idx
  on public.ca_client_bank_accounts (workspace_id, client_id);

alter table public.ca_client_bank_accounts enable row level security;
revoke all on public.ca_client_bank_accounts from public, anon, authenticated;
grant select, insert, update, delete on public.ca_client_bank_accounts to authenticated;
grant all on public.ca_client_bank_accounts to service_role;

drop policy if exists ca_client_bank_accounts_select_scoped on public.ca_client_bank_accounts;
create policy ca_client_bank_accounts_select_scoped
  on public.ca_client_bank_accounts
  for select to authenticated
  using ((select public.can_access_ca_client(client_id)));

drop policy if exists ca_client_bank_accounts_manager_insert on public.ca_client_bank_accounts;
create policy ca_client_bank_accounts_manager_insert
  on public.ca_client_bank_accounts
  for insert to authenticated
  with check (
    (select public.is_ca_workspace_manager(workspace_id))
    and exists (
      select 1 from public.ca_clients c
      where c.id = client_id and c.workspace_id = workspace_id
    )
  );

drop policy if exists ca_client_bank_accounts_manager_update on public.ca_client_bank_accounts;
create policy ca_client_bank_accounts_manager_update
  on public.ca_client_bank_accounts
  for update to authenticated
  using ((select public.is_ca_workspace_manager(workspace_id)))
  with check ((select public.is_ca_workspace_manager(workspace_id)));

drop policy if exists ca_client_bank_accounts_manager_delete on public.ca_client_bank_accounts;
create policy ca_client_bank_accounts_manager_delete
  on public.ca_client_bank_accounts
  for delete to authenticated
  using ((select public.is_ca_workspace_manager(workspace_id)));

alter table public.documents
  add column if not exists bank_account_id uuid references public.ca_client_bank_accounts(id) on delete set null;

create index if not exists documents_bank_account_idx
  on public.documents (bank_account_id)
  where bank_account_id is not null;

-- 4. Multi-line split vouchers & contra pairing columns
alter table public.transaction_allocations
  add column if not exists tally_group text check (tally_group is null or length(trim(tally_group)) <= 160),
  add column if not exists dr_cr text check (dr_cr is null or dr_cr in ('Dr', 'Cr')),
  add column if not exists bill_ref text check (bill_ref is null or length(trim(bill_ref)) <= 120),
  add column if not exists narration_suffix text check (narration_suffix is null or length(narration_suffix) <= 240),
  add column if not exists sort_order integer not null default 0;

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

  v_total := 0;
  for v_part in select value from jsonb_array_elements(p_allocations) loop
    if jsonb_typeof(v_part) <> 'object'
      or length(trim(coalesce(v_part->>'label', ''))) not between 1 and 160
      or coalesce(v_part->>'amount', '') !~ '^[0-9]{1,15}(\.[0-9]{1,4})?$'
      or (v_part->>'amount')::numeric <= 0
      or (v_part->>'ledger_account' is not null and length(trim(v_part->>'ledger_account')) not between 1 and 160)
      or (v_part->>'dr_cr' is not null and v_part->>'dr_cr' not in ('Dr', 'Cr'))
    then
      raise exception 'invalid_allocations';
    end if;
    v_total := v_total + (v_part->>'amount')::numeric;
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

alter table public.transactions
  add column if not exists voucher_type text check (voucher_type is null or voucher_type in ('Payment', 'Receipt', 'Contra', 'Journal')),
  add column if not exists paired_transaction_id uuid references public.transactions(id) on delete set null,
  add column if not exists is_contra_secondary boolean not null default false,
  add column if not exists review_status text not null default 'unreviewed' check (review_status in ('unreviewed', 'categorized', 'approved', 'exported')),
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists exported_at timestamptz;

create index if not exists transactions_paired_tx_idx
  on public.transactions (paired_transaction_id)
  where paired_transaction_id is not null;

create index if not exists transactions_ws_review_status_idx
  on public.transactions (workspace_id, review_status);

-- 5. Lightweight maker / reviewer role support (partner vs. staff)
alter table public.workspace_members
  add column if not exists ca_role text not null default 'partner' check (ca_role in ('partner', 'staff'));

create or replace function public.ca_member_role(p_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = 'public'
as $$
  select case
    when exists (
      select 1 from public.workspaces w
      where w.id = p_workspace_id and w.owner_id = auth.uid()
    ) then 'partner'
    else coalesce(
      (
        select wm.ca_role
        from public.workspace_members wm
        where wm.workspace_id = p_workspace_id and wm.user_id = auth.uid()
        limit 1
      ),
      'staff'
    )
  end;
$$;

revoke all on function public.ca_member_role(uuid) from public, anon;
grant execute on function public.ca_member_role(uuid) to authenticated;

-- 6. Feature tier gating (no price or quota changes)
insert into public.plan_feature_entitlements (plan_id, feature_key, enabled)
select p.id, f.feature_key, true
from public.billing_plans p
cross join (
  values
    ('ca_multi_bank_accounts'),
    ('ca_tally_masters_validation')
) as f(feature_key)
where p.code in (
  'ca_free', 'ca_solo', 'ca_solo_annual',
  'ca_practice', 'ca_practice_annual',
  'ca_firm', 'ca_firm_annual'
)
on conflict (plan_id, feature_key) do update set enabled = true;

insert into public.plan_feature_entitlements (plan_id, feature_key, enabled)
select p.id, f.feature_key, true
from public.billing_plans p
cross join (
  values
    ('ca_split_vouchers'),
    ('ca_contra_auto_pairing'),
    ('ca_suspense_roundtrip')
) as f(feature_key)
where p.code in (
  'ca_practice', 'ca_practice_annual',
  'ca_firm', 'ca_firm_annual'
)
on conflict (plan_id, feature_key) do update set enabled = true;

insert into public.plan_feature_entitlements (plan_id, feature_key, enabled)
select p.id, f.feature_key, true
from public.billing_plans p
cross join (
  values
    ('ca_maker_reviewer_workflow'),
    ('ca_invoice_bill_allocations')
) as f(feature_key)
where p.code in ('ca_firm', 'ca_firm_annual')
on conflict (plan_id, feature_key) do update set enabled = true;
