import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const migrationSql = fs.readFileSync(
  'database/supabase/migrations/20261228010000_pricing_v4_enforcement_and_payg_fifo.sql',
  'utf8',
);
const freePaygMigrationSql = fs.readFileSync(
  'database/supabase/migrations/20261230135959_allow_free_plan_payg.sql',
  'utf8',
);
const hardenPaygValidationSql = fs.readFileSync(
  'database/supabase/migrations/20261230172424_harden_payg_pack_validation.sql',
  'utf8',
);
const subRouteSrc = fs.readFileSync('app/api/personal/subscriptions/route.ts', 'utf8');
const invoiceMatchSrc = fs.readFileSync('app/api/ca/invoices/match/route.ts', 'utf8');
const createSubSrc = fs.readFileSync('app/api/billing/create-subscription/route.ts', 'utf8');
const createPaygSrc = fs.readFileSync('app/api/billing/create-payg-order/route.ts', 'utf8');
const billingBridgeSrc = fs.readFileSync('lib/billing-bridge.ts', 'utf8');

// Static route enforcement checks
assert.match(subRouteSrc, /normalizedInsights\.slice\(0,\s*3\)/, 'Free tier subscriptions API must cap insights to top 3');
assert.match(invoiceMatchSrc, /ca_invoice_bill_allocations/, 'invoice match route must gate on ca_invoice_bill_allocations');
assert.match(invoiceMatchSrc, /status:\s*503/, 'invoice match route must return 503 on feature check RPC error');
assert.match(createSubSrc, /plan_checkout_pending/, 'create-subscription must return 503 plan_checkout_pending when razorpay_plan_id is null');
assert.match(createPaygSrc, /pack_type|packType\s*===\s*"personal"/, 'create-payg-order must support personal PAYG packs');
assert.doesNotMatch(createPaygSrc, /paid_plan_required/, 'create-payg-order must allow Free tiers to buy PAYG packs');
assert.doesNotMatch(billingBridgeSrc, /Active paid Personal subscription required|Active CA subscription required/, 'reservePayg must allow Free tiers');

const db = new PGlite();
await db.exec(`
  create schema auth;
  create role anon;
  create role authenticated;
  create role service_role;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

  create table auth.users (id uuid primary key);
  create table public.profiles (id uuid primary key, role text default 'user');
  create table public.workspaces (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users(id),
    workspace_type text not null,
    deleted_at timestamptz,
    created_at timestamptz not null default now()
  );
  create table public.workspace_members (
    workspace_id uuid not null references public.workspaces(id),
    user_id uuid not null references auth.users(id),
    role text not null,
    client_id uuid
  );
  create table public.financial_accounts (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references public.workspaces(id),
    name text not null,
    institution text,
    account_type text not null,
    currency text not null,
    last4 text,
    active boolean not null default true,
    created_by uuid not null
  );
  create table public.documents (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references public.workspaces(id),
    status text not null default 'queued',
    page_count integer,
    source_sha256 text,
    error_code text,
    error_message text,
    extracted_at timestamptz
  );
  create table public.transactions (
    id uuid primary key default gen_random_uuid(),
    document_id uuid,
    workspace_id uuid
  );
  create table public.ca_reconciliation_items (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid,
    transaction_id uuid
  );
  create table public.ca_clients (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid,
    status text not null default 'active'
  );
  create table public.processing_jobs (
    id uuid primary key default gen_random_uuid(),
    document_id uuid,
    workspace_id uuid,
    status text,
    stage text,
    completed_at timestamptz,
    lease_until timestamptz,
    worker_id text,
    error_code text,
    error_message text
  );
  create function public.is_ca_workspace_manager(p_workspace_id uuid) returns boolean language sql stable as $$
    select exists(select 1 from public.workspaces where id = p_workspace_id and owner_id = auth.uid() and workspace_type = 'ca')
      or exists(select 1 from public.workspace_members where workspace_id = p_workspace_id and user_id = auth.uid() and role in ('admin','owner'));
  $$;
  create table public.document_usage (
    document_id uuid primary key references public.documents(id),
    workspace_id uuid not null references public.workspaces(id),
    user_id uuid not null,
    period_start date not null default date_trunc('month', now() at time zone 'UTC')::date,
    pages integer not null default 0,
    payg_pages integer not null default 0,
    quota_reset_at timestamptz
  );
  create table public.billing_plans (
    id uuid primary key default gen_random_uuid(),
    family text not null,
    code text unique not null,
    name text not null,
    billing_interval text not null,
    amount_inr_paise bigint,
    page_limit integer,
    upload_limit integer,
    seat_limit integer,
    client_limit integer,
    features jsonb not null default '[]'::jsonb,
    razorpay_plan_id text,
    active boolean not null default true,
    sort_order integer not null default 0,
    updated_at timestamptz not null default now()
  );
  create table public.plan_feature_entitlements (
    plan_id uuid not null references public.billing_plans(id) on delete cascade,
    feature_key text not null,
    enabled boolean not null default true,
    primary key (plan_id, feature_key)
  );
  create table public.subscriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id),
    workspace_id uuid references public.workspaces(id),
    plan_id uuid not null references public.billing_plans(id),
    billing_interval text not null,
    status text not null default 'created',
    razorpay_subscription_id text,
    razorpay_customer_id text,
    current_period_start timestamptz,
    current_period_end timestamptz,
    cancel_at_period_end boolean not null default false,
    metadata jsonb not null default '{}'::jsonb,
    provider_event_at bigint not null default 0,
    created_at timestamptz not null default now()
  );
  create table public.payment_transactions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null,
    workspace_id uuid,
    plan_id uuid,
    subscription_id uuid,
    kind text not null,
    status text not null,
    amount_inr_paise bigint not null,
    currency text not null default 'INR',
    razorpay_order_id text,
    razorpay_payment_id text unique,
    metadata jsonb not null default '{}'::jsonb
  );
  create table public.billing_webhook_events (
    razorpay_event_id text primary key,
    event_name text not null,
    payload jsonb not null,
    processed_at timestamptz,
    processing_error text,
    created_at timestamptz not null default now()
  );
  create table public.payg_packs (
    id uuid primary key default gen_random_uuid(),
    code text unique not null,
    name text not null,
    pages integer not null,
    amount_inr_paise bigint not null,
    active boolean not null default true,
    sort_order integer not null default 0,
    created_at timestamptz not null default now()
  );
  create table public.payg_credit_ledger (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id),
    workspace_id uuid references public.workspaces(id),
    pack_id uuid references public.payg_packs(id),
    payment_transaction_id uuid references public.payment_transactions(id),
    pages_delta integer not null,
    reason text not null,
    expires_at timestamptz,
    created_at timestamptz not null default clock_timestamp()
  );
  create unique index payg_ledger_payment_reason_unique
    on public.payg_credit_ledger (payment_transaction_id, reason)
    where payment_transaction_id is not null;

  create function public.is_admin() returns boolean language sql stable as $$
    select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin');
  $$;
  create function public.is_workspace_member(wid uuid) returns boolean language sql stable as $$
    select exists(select 1 from public.workspaces where id = wid and owner_id = auth.uid())
      or exists(select 1 from public.workspace_members where workspace_id = wid and user_id = auth.uid());
  $$;
  create function public.effective_workspace_plan(p_workspace uuid) returns uuid language plpgsql stable as $$
    declare v_plan uuid; v_type text; v_owner uuid;
    begin
      select workspace_type, owner_id into v_type, v_owner from public.workspaces where id = p_workspace;
      if v_type = 'ca' then
        select plan_id into v_plan from public.subscriptions
        where workspace_id = p_workspace and status = 'active' and current_period_end > now()
        limit 1;
        if v_plan is null then
          select id into v_plan from public.billing_plans where code = 'ca_free';
        end if;
      else
        select plan_id into v_plan from public.subscriptions
        where user_id = v_owner and workspace_id is null and status = 'active' and current_period_end > now()
        limit 1;
        if v_plan is null then
          select id into v_plan from public.billing_plans where code = 'personal_free';
        end if;
      end if;
      return v_plan;
    end;
  $$;
  create function public.has_plan_feature(p_user_id uuid, p_workspace_id uuid, p_feature_key text)
  returns boolean language plpgsql stable security definer as $$
    declare v_plan public.billing_plans%rowtype; v_base text; v_features jsonb;
    begin
      if auth.uid() is null or p_user_id is distinct from auth.uid() or not public.is_workspace_member(p_workspace_id)
        or p_feature_key is null or length(p_feature_key) > 100 then return false; end if;
      if public.is_admin() then return true; end if;
      select * into v_plan from public.billing_plans where id = public.effective_workspace_plan(p_workspace_id);
      if v_plan.id is null then return false; end if;
      v_features := coalesce(v_plan.features, '[]'::jsonb);
      foreach v_base in array case when v_plan.family='personal'
        then array['personal_pro','personal_plus','personal_free']
        else array['ca_firm','ca_practice','ca_solo'] end loop
        if (v_base='personal_pro' and v_features ? 'all_pro') or
           (v_base='personal_plus' and v_features ? 'all_plus') or
           (v_base='personal_free' and v_features ? 'all_free') or
           (v_base='ca_firm' and v_features ? 'all_firm') or
           (v_base='ca_practice' and v_features ? 'all_practice') or
           (v_base='ca_solo' and v_features ? 'all_solo') then
          v_features := v_features || coalesce((select features from public.billing_plans where code = v_base), '[]'::jsonb);
        end if;
      end loop;
      return v_features ? p_feature_key;
    end;
  $$;

  insert into public.billing_plans (family, code, name, billing_interval, amount_inr_paise, page_limit, upload_limit, seat_limit, client_limit, razorpay_plan_id, features) values
    ('personal', 'personal_free', 'Free', 'monthly', 0, 15, 2, null, null, null, '["xlsx_export","basic_money_assistant"]'::jsonb),
    ('personal', 'personal_plus', 'Personal Plus', 'monthly', 19900, 150, 20, null, null, 'plan_plus_keep_m', '["all_free"]'::jsonb),
    ('personal', 'personal_plus_annual', 'Personal Plus', 'yearly', 199000, 150, 20, null, null, 'plan_plus_keep_y', '["all_free"]'::jsonb),
    ('personal', 'personal_pro', 'Personal Pro', 'monthly', 34900, 500, 40, null, null, 'plan_old_pro_m', '["all_plus"]'::jsonb),
    ('personal', 'personal_pro_annual', 'Personal Pro', 'yearly', 349000, 500, 40, null, null, 'plan_old_pro_y', '["all_plus"]'::jsonb),
    ('ca', 'ca_free', 'CA Free', 'monthly', 0, 25, 2, 1, 2, null, '["xlsx_export"]'::jsonb),
    ('ca', 'ca_solo', 'CA Solo', 'monthly', 69900, 600, 50, 1, 25, 'plan_old_solo_m', '[]'::jsonb),
    ('ca', 'ca_solo_annual', 'CA Solo', 'yearly', 699000, 600, 50, 1, 25, 'plan_old_solo_y', '["all_solo"]'::jsonb),
    ('ca', 'ca_practice', 'CA Practice', 'monthly', 179900, 2000, 200, 5, 100, 'plan_old_prac_m', '["all_solo"]'::jsonb),
    ('ca', 'ca_practice_annual', 'CA Practice', 'yearly', 1799000, 2000, 200, 5, 100, 'plan_old_prac_y', '["all_solo"]'::jsonb),
    ('ca', 'ca_firm', 'CA Firm', 'monthly', 399900, 5000, 600, 12, null, 'plan_old_firm_m', '["all_practice"]'::jsonb),
    ('ca', 'ca_firm_annual', 'CA Firm', 'yearly', 3999000, 5000, 600, 12, null, 'plan_old_firm_y', '["all_practice"]'::jsonb);

  insert into public.payg_packs (code, name, pages, amount_inr_paise, active) values
    ('pages_500', '500 Page Pack', 500, 75000, true),
    ('pages_2000', '2,000 Page Pack', 2000, 240000, true),
    ('pages_5000', '5,000 Page Pack', 5000, 450000, true);
`);

// Apply our forward migrations
await db.exec(migrationSql);
await db.exec(freePaygMigrationSql);
await db.exec(hardenPaygValidationSql);

// Attach validate_billing_integrity trigger on payment_transactions & subscriptions
await db.exec(`
  create trigger payment_transactions_validate_billing_integrity
  before insert or update on public.payment_transactions
  for each row execute function public.validate_billing_integrity();
  create trigger subscriptions_validate_billing_integrity
  before insert or update on public.subscriptions
  for each row execute function public.validate_billing_integrity();
`);

// Verify personal_plus keeps existing Razorpay IDs, changed prices cleared to NULL
const planRows = (await db.query(`select code, amount_inr_paise, page_limit, upload_limit, account_limit, client_limit, razorpay_plan_id from public.billing_plans order by code`)).rows;
const byCode = Object.fromEntries(planRows.map((r) => [r.code, r]));
assert.equal(byCode.personal_plus.razorpay_plan_id, 'plan_plus_keep_m');
assert.equal(byCode.personal_plus_annual.razorpay_plan_id, 'plan_plus_keep_y');
for (const c of ['personal_pro', 'personal_pro_annual', 'ca_solo', 'ca_solo_annual', 'ca_practice', 'ca_practice_annual', 'ca_firm', 'ca_firm_annual']) {
  assert.equal(byCode[c].razorpay_plan_id, null, `${c} must clear stale razorpay_plan_id`);
}
assert.equal(byCode.personal_free.account_limit, 1);
assert.equal(byCode.personal_plus.account_limit, 3);
assert.equal(byCode.personal_pro.account_limit, 8);
assert.equal(byCode.ca_solo.client_limit, 15);
assert.equal(byCode.ca_practice.client_limit, 50);
assert.equal(byCode.ca_firm.client_limit, 200);

// Verify PAYG packs
const activePacks = (await db.query(`select code, workspace_type, pages, amount_inr_paise::int as paise from public.payg_packs where active = true order by workspace_type, sort_order`)).rows;
assert.deepEqual(activePacks, [
  { code: 'ca_pages_250', workspace_type: 'ca', pages: 250, paise: 75000 },
  { code: 'ca_pages_1000', workspace_type: 'ca', pages: 1000, paise: 250000 },
  { code: 'ca_pages_2500', workspace_type: 'ca', pages: 2500, paise: 500000 },
  { code: 'personal_pages_50', workspace_type: 'personal', pages: 50, paise: 19900 },
  { code: 'personal_pages_150', workspace_type: 'personal', pages: 150, paise: 54900 },
]);

// Seed users & workspaces
const uFree = '00000000-0000-0000-0000-000000000001';
const uPlus = '00000000-0000-0000-0000-000000000002';
const uPro  = '00000000-0000-0000-0000-000000000003';
const uCa   = '00000000-0000-0000-0000-000000000004';
for (const u of [uFree, uPlus, uPro, uCa]) {
  await db.query(`insert into auth.users(id) values($1)`, [u]);
  await db.query(`insert into public.profiles(id) values($1)`, [u]);
}

const wsFree = (await db.query(`insert into public.workspaces(owner_id, workspace_type) values($1, 'personal') returning id`, [uFree])).rows[0].id;
const wsPlus = (await db.query(`insert into public.workspaces(owner_id, workspace_type) values($1, 'personal') returning id`, [uPlus])).rows[0].id;
const wsPro  = (await db.query(`insert into public.workspaces(owner_id, workspace_type) values($1, 'personal') returning id`, [uPro])).rows[0].id;
const wsCa   = (await db.query(`insert into public.workspaces(owner_id, workspace_type) values($1, 'ca') returning id`, [uCa])).rows[0].id;

const setSub = async (userId, workspaceId, planCode) => {
  await db.query(`delete from public.subscriptions where user_id = $1 and workspace_id is not distinct from $2`, [userId, workspaceId]);
  if (planCode) {
    await db.query(`
      insert into public.subscriptions (user_id, workspace_id, plan_id, billing_interval, status, current_period_start, current_period_end)
      select $1, $2, id, billing_interval, 'active', now() - interval '1 day', now() + interval '30 days'
      from public.billing_plans where code = $3
    `, [userId, workspaceId, planCode]);
  }
};

const hasFeat = async (userId, wsId, key) => {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId]);
  return (await db.query(`select public.has_plan_feature($1, $2, $3) as ok`, [userId, wsId, key])).rows[0].ok;
};

// (a) All 7 CA feature keys at exact tiers (and false below)
await setSub(uCa, wsCa, null); // ca_free
for (const k of ['xlsx_export', 'tally_exports', 'ca_multi_bank_accounts', 'ca_tally_masters_validation', 'ca_split_vouchers', 'ca_contra_auto_pairing', 'ca_suspense_roundtrip', 'ca_maker_reviewer_workflow', 'ca_invoice_bill_allocations']) {
  assert.equal(await hasFeat(uCa, wsCa, k), false, `ca_free must not have ${k}`);
}
await setSub(uCa, wsCa, 'ca_solo');
for (const k of ['ca_multi_bank_accounts', 'ca_tally_masters_validation', 'tally_exports', 'xlsx_export', 'json_export']) {
  assert.equal(await hasFeat(uCa, wsCa, k), true, `ca_solo must have ${k}`);
}
for (const k of ['ca_split_vouchers', 'ca_contra_auto_pairing', 'ca_suspense_roundtrip', 'ca_maker_reviewer_workflow', 'ca_invoice_bill_allocations']) {
  assert.equal(await hasFeat(uCa, wsCa, k), false, `ca_solo must not have ${k}`);
}
await setSub(uCa, wsCa, 'ca_practice');
for (const k of ['ca_split_vouchers', 'ca_contra_auto_pairing', 'ca_suspense_roundtrip', 'priority_processing']) {
  assert.equal(await hasFeat(uCa, wsCa, k), true, `ca_practice must have ${k}`);
}
for (const k of ['ca_maker_reviewer_workflow', 'scheduled_exports', 'ca_invoice_bill_allocations']) {
  assert.equal(await hasFeat(uCa, wsCa, k), false, `ca_practice must not have ${k}`);
}
await setSub(uCa, wsCa, 'ca_firm');
for (const k of ['ca_maker_reviewer_workflow', 'scheduled_exports', 'ca_invoice_bill_allocations', 'higher_processing_priority']) {
  assert.equal(await hasFeat(uCa, wsCa, k), true, `ca_firm must have ${k}`);
}

// (b) & (c) Personal entitlements
assert.equal(await hasFeat(uFree, wsFree, 'csv_export'), true);
assert.equal(await hasFeat(uFree, wsFree, 'xlsx_export'), false);
assert.equal(await hasFeat(uFree, wsFree, 'basic_money_assistant'), false);

await setSub(uPlus, null, 'personal_plus');
assert.equal(await hasFeat(uPlus, wsPlus, 'xlsx_export'), true);
assert.equal(await hasFeat(uPlus, wsPlus, 'subscription_calendar'), true);
assert.equal(await hasFeat(uPlus, wsPlus, 'basic_money_assistant'), false);
assert.equal(await hasFeat(uPlus, wsPlus, 'json_export'), false);
assert.equal(await hasFeat(uPlus, wsPlus, 'scheduled_exports'), false);

await setSub(uPro, null, 'personal_pro');
for (const k of ['xlsx_export', 'json_export', 'scheduled_exports', 'basic_money_assistant', 'advanced_money_assistant', 'long_range_money_assistant']) {
  assert.equal(await hasFeat(uPro, wsPro, k), true, `personal_pro must have ${k}`);
}

// (d) DB-driven Personal bank account caps: 1 / 3 / 8
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uFree]);
await db.query(`select public.create_personal_financial_account('Free 1')`);
await assert.rejects(() => db.query(`select public.create_personal_financial_account('Free 2')`), /multiple_accounts_plan_required/);

await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uPlus]);
for (let i = 1; i <= 3; i++) await db.query(`select public.create_personal_financial_account($1)`, [`Plus ${i}`]);
await assert.rejects(() => db.query(`select public.create_personal_financial_account('Plus 4')`), /multiple_accounts_plan_required/);

await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uPro]);
for (let i = 1; i <= 8; i++) await db.query(`select public.create_personal_financial_account($1)`, [`Pro ${i}`]);
await assert.rejects(() => db.query(`select public.create_personal_financial_account('Pro 9')`), /multiple_accounts_plan_required/);

// (e) Personal + CA PAYG: webhook 12-month expiry, Free blocking, workspace isolation, FIFO, idempotent refund
const txPersonal = (await db.query(`
  insert into public.payment_transactions (user_id, workspace_id, kind, status, amount_inr_paise, currency, razorpay_order_id, metadata)
  values ($1, $2, 'payg', 'created', 19900, 'INR', 'order_p_1', '{"pack_code":"personal_pages_50","pages":50}'::jsonb)
  returning id
`, [uPlus, wsPlus])).rows[0].id;

await db.query(`select public.apply_billing_webhook('evt_p1', 'payment.captured', 1700000000, $1::jsonb)`, [
  JSON.stringify({ payment: { entity: { id: 'pay_p1', order_id: 'order_p_1', amount: 19900, currency: 'INR', status: 'captured' } } }),
]);
const lotFromWebhook = (await db.query(`select pages_delta, remaining_pages, expires_at from public.payg_credit_ledger where payment_transaction_id = $1`, [txPersonal])).rows[0];
assert.equal(lotFromWebhook.pages_delta, 50);
assert.equal(lotFromWebhook.remaining_pages, 50);
assert.ok(lotFromWebhook.expires_at, 'apply_billing_webhook must set 12-month expires_at');

// Seed 2 lots on wsPlus: earlier expiry (10 pg) & later expiry (50 pg from webhook), plus 1 expired lot (100 pg)
const lotSoon = (await db.query(`
  insert into public.payg_credit_ledger (user_id, workspace_id, pages_delta, remaining_pages, reason, expires_at)
  values ($1, $2, 10, 10, 'payg_purchase', clock_timestamp() + interval '10 days') returning id
`, [uPlus, wsPlus])).rows[0].id;
await db.query(`
  insert into public.payg_credit_ledger (user_id, workspace_id, pages_delta, remaining_pages, reason, expires_at)
  values ($1, $2, 100, 100, 'payg_purchase', clock_timestamp() - interval '1 day')
`, [uPlus, wsPlus]);

// Document on wsFree without PAYG credits cannot exceed monthly limit
const docFree = (await db.query(`insert into public.documents(workspace_id, status, page_count) values($1, 'queued', 12) returning id`, [wsFree])).rows[0].id;
await db.query(`insert into public.document_usage(document_id, workspace_id, user_id) values($1, $2, $3)`, [docFree, wsFree, uFree]);
await assert.rejects(() => db.query(`select public.check_document_page_quota($1, 12)`, [docFree]), /monthly_page_limit_reached/);

// Missing, unknown, and wrong-scope pack_code fail validate_billing_integrity()
await assert.rejects(() => db.query(`
  insert into public.payment_transactions (user_id, workspace_id, kind, status, amount_inr_paise, currency, razorpay_order_id, metadata)
  values ($1, $2, 'payg', 'created', 19900, 'INR', 'order_missing_pack', '{}'::jsonb)
`, [uFree, wsFree]), /payg_pack_code_required/);

await assert.rejects(() => db.query(`
  insert into public.payment_transactions (user_id, workspace_id, kind, status, amount_inr_paise, currency, razorpay_order_id, metadata)
  values ($1, $2, 'payg', 'created', 19900, 'INR', 'order_unknown_pack', '{"pack_code":"nonexistent_pack","pages":50}'::jsonb)
`, [uFree, wsFree]), /payg_pack_not_found/);

await assert.rejects(() => db.query(`
  insert into public.payment_transactions (user_id, workspace_id, kind, status, amount_inr_paise, currency, razorpay_order_id, metadata)
  values ($1, $2, 'payg', 'created', 75000, 'INR', 'order_bad_scope', '{"pack_code":"ca_pages_250","pages":250}'::jsonb)
`, [uFree, wsFree]), /payg_pack_workspace_mismatch/);

// UPDATE path is also strictly enforced
await assert.rejects(() => db.query(`
  update public.payment_transactions set metadata = '{}'::jsonb where id = $1
`, [txPersonal]), /payg_pack_code_required/);

await assert.rejects(() => db.query(`
  update public.payment_transactions set metadata = '{"pack_code":"unknown_pack"}'::jsonb where id = $1
`, [txPersonal]), /payg_pack_not_found/);

await assert.rejects(() => db.query(`
  update public.payment_transactions set metadata = '{"pack_code":"ca_pages_250"}'::jsonb where id = $1
`, [txPersonal]), /payg_pack_workspace_mismatch/);

// Document on wsPlus uses monthly 60 FIRST, then overage 15 = 10 from lotSoon + 5 from lotFromWebhook (FIFO)
const docPlus = (await db.query(`insert into public.documents(workspace_id, status, page_count) values($1, 'queued', 75) returning id`, [wsPlus])).rows[0].id;
await db.query(`insert into public.document_usage(document_id, workspace_id, user_id) values($1, $2, $3)`, [docPlus, wsPlus, uPlus]);
await db.query(`select public.enforce_document_page_quota($1, 75)`, [docPlus]);

const afterSoon = (await db.query(`select remaining_pages from public.payg_credit_ledger where id = $1`, [lotSoon])).rows[0].remaining_pages;
const afterLate = (await db.query(`select remaining_pages from public.payg_credit_ledger where payment_transaction_id = $1`, [txPersonal])).rows[0].remaining_pages;
assert.equal(afterSoon, 0, 'earliest expiring lot must drain first (FIFO)');
assert.equal(afterLate, 45, 'second lot must absorb remaining 5 pages');

// Workspace isolation: uPro cannot spend wsPlus lots
const docPro = (await db.query(`insert into public.documents(workspace_id, status, page_count) values($1, 'queued', 160) returning id`, [wsPro])).rows[0].id;
await db.query(`insert into public.document_usage(document_id, workspace_id, user_id) values($1, $2, $3)`, [docPro, wsPro, uPro]);
await assert.rejects(() => db.query(`select public.check_document_page_quota($1, 160)`, [docPro]), /monthly_page_limit_reached/);

// Idempotent refund restores exact original lots
const r1 = (await db.query(`select public.refund_document_payg_pages($1) as n`, [docPlus])).rows[0].n;
const r2 = (await db.query(`select public.refund_document_payg_pages($1) as n`, [docPlus])).rows[0].n;
assert.equal(r1, 15, 'refund must restore 15 allocated pages');
assert.equal(r2, 0, 'second refund call must be idempotent');
assert.equal((await db.query(`select remaining_pages from public.payg_credit_ledger where id = $1`, [lotSoon])).rows[0].remaining_pages, 10);
assert.equal((await db.query(`select remaining_pages from public.payg_credit_ledger where payment_transaction_id = $1`, [txPersonal])).rows[0].remaining_pages, 50);

// (f) get_statement_upload_allowance: paid Personal vs Free Personal (0 PAYG), paid CA vs Free CA (0 PAYG)
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uPlus]);
const allowPlus = (await db.query(`select public.get_statement_upload_allowance($1) as a`, [wsPlus])).rows[0].a;
assert.equal(allowPlus.paygBalance, 60, 'paid personal allowance must sum unexpired remaining_pages (10 + 50)');

await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uFree]);
await db.query(`
  insert into public.payg_credit_ledger (user_id, workspace_id, pages_delta, remaining_pages, reason, expires_at)
  values ($1, $2, 25, 25, 'payg_purchase', clock_timestamp() + interval '30 days')
`, [uFree, wsFree]);
const allowFree = (await db.query(`select public.get_statement_upload_allowance($1) as a`, [wsFree])).rows[0].a;
assert.equal(allowFree.paygBalance, 25, 'personal_free must report real unexpired PAYG balance');

// Free Personal can pass check_document_page_quota and FIFO-drain after monthly 10-page limit
const freeCheck = (await db.query(`select public.check_document_page_quota($1, 12) as c`, [docFree])).rows[0].c;
assert.equal(freeCheck.allowed, true, 'personal_free with PAYG balance must pass page quota check');
await db.query(`select public.enforce_document_page_quota($1, 12)`, [docFree]);
const allowFreeAfter = (await db.query(`select public.get_statement_upload_allowance($1) as a`, [wsFree])).rows[0].a;
assert.equal(allowFreeAfter.paygBalance, 23, 'personal_free must FIFO-drain 2 overage pages after monthly 10');
assert.equal(await hasFeat(uFree, wsFree, 'xlsx_export'), false, 'PAYG must not unlock paid Personal features');

// CA Free reports real unexpired PAYG balance and does NOT unlock paid CA features
await setSub(uCa, wsCa, null);
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uCa]);
const caLotSoon = (await db.query(`
  insert into public.payg_credit_ledger (user_id, workspace_id, pages_delta, remaining_pages, reason, expires_at)
  values ($1, $2, 20, 20, 'payg_purchase', clock_timestamp() + interval '5 days') returning id
`, [uCa, wsCa])).rows[0].id;
const caLotLate = (await db.query(`
  insert into public.payg_credit_ledger (user_id, workspace_id, pages_delta, remaining_pages, reason, expires_at)
  values ($1, $2, 50, 50, 'payg_purchase', clock_timestamp() + interval '200 days') returning id
`, [uCa, wsCa])).rows[0].id;
const allowCaFree = (await db.query(`select public.get_statement_upload_allowance($1) as a`, [wsCa])).rows[0].a;
assert.equal(allowCaFree.paygBalance, 70, 'ca_free must report real unexpired PAYG balance');
assert.equal(await hasFeat(uCa, wsCa, 'tally_exports'), false, 'PAYG must not unlock paid CA features');

// (g) get_ca_workspace_usage after purchase, partial FIFO drain, and simulated expiry
await setSub(uCa, wsCa, 'ca_solo');
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uCa]);
let caUsage = (await db.query(`select * from public.get_ca_workspace_usage($1)`, [wsCa])).rows[0];
assert.equal(Number(caUsage.payg_balance), 70, 'ca_solo usage must sum unexpired positive lots (20 + 50)');
const allowCaSolo = (await db.query(`select public.get_statement_upload_allowance($1) as a`, [wsCa])).rows[0].a;
assert.equal(allowCaSolo.paygBalance, 70, 'ca_solo allowance must match usage payg_balance');

// Drain 325 pages on ca_solo (monthly 300 => overage 25 = 20 from caLotSoon + 5 from caLotLate)
const docCa = (await db.query(`insert into public.documents(workspace_id, status, page_count, source_sha256) values($1, 'processing', 325, 'sha_ca_1') returning id`, [wsCa])).rows[0].id;
await db.query(`insert into public.document_usage(document_id, workspace_id, user_id) values($1, $2, $3)`, [docCa, wsCa, uCa]);
await db.query(`select public.enforce_document_page_quota($1, 325)`, [docCa]);

caUsage = (await db.query(`select * from public.get_ca_workspace_usage($1)`, [wsCa])).rows[0];
assert.equal(Number(caUsage.payg_balance), 45, 'ca_solo payg_balance must reflect partial FIFO drain (70 - 25 = 45)');

// (h) rollback_partial_statement_finalization restores original FIFO lots idempotently
const rb1 = (await db.query(`select public.rollback_partial_statement_finalization($1, $2, 'sha_ca_1') as ok`, [docCa, wsCa])).rows[0].ok;
const rb2 = (await db.query(`select public.rollback_partial_statement_finalization($1, $2, 'sha_ca_1') as ok`, [docCa, wsCa])).rows[0].ok;
assert.equal(rb1, true);
assert.equal(rb2, true);
assert.equal((await db.query(`select remaining_pages from public.payg_credit_ledger where id = $1`, [caLotSoon])).rows[0].remaining_pages, 20);
assert.equal((await db.query(`select remaining_pages from public.payg_credit_ledger where id = $1`, [caLotLate])).rows[0].remaining_pages, 50);
assert.equal((await db.query(`select payg_pages from public.document_usage where document_id = $1`, [docCa])).rows[0].payg_pages, 0);

// Simulated expiry removes expired lot from get_ca_workspace_usage
await db.query(`update public.payg_credit_ledger set expires_at = clock_timestamp() - interval '1 hour' where id = $1`, [caLotSoon]);
caUsage = (await db.query(`select * from public.get_ca_workspace_usage($1)`, [wsCa])).rows[0];
assert.equal(Number(caUsage.payg_balance), 50, 'expired lot must be excluded from get_ca_workspace_usage');

console.log('pricing-v4-payg-fifo: all assertions passed');
await db.close();
