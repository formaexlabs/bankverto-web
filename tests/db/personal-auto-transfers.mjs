import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';

const db = new PGlite();
try {
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'authenticated')$$;

    CREATE TABLE workspaces (
      id uuid PRIMARY KEY,
      owner_id uuid,
      workspace_type text,
      created_at timestamptz DEFAULT now(),
      deleted_at timestamptz,
      basic boolean DEFAULT true,
      advanced boolean DEFAULT true
    );
    CREATE TABLE financial_accounts (
      id uuid PRIMARY KEY,
      workspace_id uuid,
      name text,
      account_type text DEFAULT 'bank',
      active boolean DEFAULT true
    );
    CREATE TABLE documents (
      id uuid PRIMARY KEY,
      workspace_id uuid,
      financial_account_id uuid,
      status text DEFAULT 'completed'
    );
    CREATE TABLE categories (
      id uuid PRIMARY KEY,
      name text
    );
    CREATE TABLE ca_clients (
      id uuid PRIMARY KEY,
      workspace_id uuid,
      status text DEFAULT 'active'
    );
    CREATE TABLE client_documents (
      client_id uuid,
      document_id uuid
    );
    CREATE TABLE ca_ledger_mappings (
      workspace_id uuid,
      category_id uuid,
      ledger_account text,
      tax_code text
    );
    CREATE TABLE transaction_allocations (
      id uuid PRIMARY KEY,
      transaction_id uuid,
      position integer,
      label text,
      amount numeric(20,4),
      ledger_account text
    );
    CREATE TABLE transactions (
      id uuid PRIMARY KEY,
      workspace_id uuid,
      document_id uuid,
      transaction_date date,
      value_date date,
      transaction_time text,
      bank_reference text,
      running_balance numeric(20,4),
      statement_sequence integer,
      source_page integer,
      source_row integer,
      currency text DEFAULT 'INR',
      category_id uuid,
      category_source text,
      category_confidence numeric,
      category_review_required boolean DEFAULT false,
      category_rationale text,
      amount numeric(20,4),
      direction text,
      merchant_name text,
      merchant_name_source text,
      merchant_name_confidence numeric,
      merchant_name_incomplete boolean DEFAULT false,
      merchant_raw text,
      description text,
      manual_description text,
      transaction_label text,
      humanized_description text,
      semantic_model text,
      semantic_counterparty text,
      transaction_type text,
      payment_rail text,
      identity_type text,
      confidence numeric,
      review_required boolean DEFAULT false,
      duplicate_candidate boolean DEFAULT false
    );
    CREATE TABLE transaction_links (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      workspace_id uuid,
      debit_id uuid UNIQUE,
      credit_id uuid UNIQUE,
      kind text,
      created_by uuid,
      created_at timestamptz DEFAULT now()
    );
    CREATE TABLE export_schedules (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      workspace_id uuid UNIQUE,
      requested_by uuid,
      client_id uuid,
      format text,
      frequency text,
      enabled boolean DEFAULT true,
      next_run_at timestamptz,
      last_attempt_on date,
      last_export_id uuid,
      pending_export_id uuid,
      last_error_code text,
      updated_at timestamptz DEFAULT now()
    );
    CREATE TABLE exports (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      workspace_id uuid,
      requested_by uuid,
      format text,
      status text,
      from_date date,
      to_date date,
      client_id uuid,
      row_count integer,
      expires_at timestamptz
    );
    CREATE TABLE export_snapshot_rows (
      export_id uuid,
      ordinal integer,
      payload jsonb
    );
    CREATE TABLE audit_logs (
      workspace_id uuid,
      actor_id uuid,
      action text,
      entity_type text,
      entity_id uuid,
      metadata jsonb
    );

    CREATE FUNCTION has_plan_feature(uid uuid, ws uuid, feature text) RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT uid = auth.uid() AND owner_id = auth.uid() FROM public.workspaces WHERE id = ws
    $$;
    CREATE FUNCTION is_ca_workspace_manager(ws uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
    CREATE FUNCTION is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
    CREATE FUNCTION consume_api_quota(p_bucket text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
  `);

  const m0 = fs.readFileSync('database/supabase/migrations/20261104165715_account_scoped_analytics.sql', 'utf8');
  await db.exec(m0);

  const m1 = fs.readFileSync('database/supabase/migrations/20261213120031_polish_account_duplicates_subscriptions_ca_rules.sql', 'utf8');
  await db.exec(m1.slice(m1.indexOf('CREATE OR REPLACE VIEW public.personal_spending_events'), m1.indexOf('CREATE OR REPLACE FUNCTION public.personal_analytics_for_account')));

  const m2 = fs.readFileSync('database/supabase/migrations/20261213145354_personal_auto_transfers_and_ist_exports.sql', 'utf8');
  await db.exec(m2);

  const owner = randomUUID();
  const ws = randomUUID();
  await db.query('INSERT INTO workspaces(id, owner_id, workspace_type) VALUES($1, $2, $3)', [ws, owner, 'personal']);

  const accA = randomUUID();
  const accB = randomUUID();
  await db.query('INSERT INTO financial_accounts(id, workspace_id, name, account_type) VALUES($1, $2, $3, $4), ($5, $2, $6, $7)', [
    accA, ws, 'HDFC Savings', 'bank', accB, 'ICICI Card', 'credit_card',
  ]);

  const docA = randomUUID();
  const docB = randomUUID();
  const docUnassigned1 = randomUUID();
  const docUnassigned2 = randomUUID();
  await db.query('INSERT INTO documents(id, workspace_id, financial_account_id) VALUES($1, $2, $3), ($4, $2, $5), ($6, $2, NULL), ($7, $2, NULL)', [
    docA, ws, accA, docB, accB, docUnassigned1, docUnassigned2,
  ]);

  const tx = async (doc, date, dir, amount, merchant, raw, ref = null) => {
    const id = randomUUID();
    await db.query(
      'INSERT INTO transactions(id, workspace_id, document_id, transaction_date, direction, amount, currency, merchant_name, merchant_raw, bank_reference) VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [id, ws, doc, date, dir, amount, 'INR', merchant, raw, ref],
    );
    return id;
  };

  // Salary + real expense
  await tx(docA, '2026-04-01', 'credit', '50000.00', 'Employer', 'NEFT SALARY');
  await tx(docA, '2026-04-02', 'debit', '1200.00', 'Grocer', 'UPI GROCER');
  // Cross-account transfer within 2 days (should auto-pair and be excluded from consolidated gross inflow/outflow)
  await tx(docA, '2026-04-03', 'debit', '10000.00', 'ICICI Payment', 'NEFT TO ICICI');
  await tx(docB, '2026-04-05', 'credit', '10000.00', 'Payment Received', 'NEFT FROM HDFC');
  // Explicit self-transfer (unpaired)
  await tx(docA, '2026-04-06', 'debit', '5000.00', 'Self Transfer', 'UPI SELF TRANSFER TO OWN ACCOUNT');

  // Overlapping unassigned uploads (docUnassigned2 duplicates docUnassigned1)
  await tx(docUnassigned1, '2026-04-07', 'debit', '450.00', 'Cafe', 'UPI CAFE 1', 'UTR123456');
  await tx(docUnassigned2, '2026-04-07', 'debit', '450.00', 'Cafe', 'UPI CAFE 1', 'UTR123456');

  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [owner]);

  // 1. Test unassigned duplicate detection
  const dupCount = (await db.query('SELECT detect_account_duplicate_transactions($1, NULL) AS c', [docUnassigned2])).rows[0].c;
  assert.equal(dupCount, 1, 'Unassigned overlapping statement row should be flagged as duplicate_candidate');

  // 2. Test auto_pair_personal_transfers (0 to 2 days)
  const paired = (await db.query('SELECT auto_pair_personal_transfers($1, 2) AS c', [ws])).rows[0].c;
  assert.equal(paired, 1, 'Matching opposite-direction 10000 transfer within 2 days should auto-pair');

  // 3. Test consolidated personal_analytics excludes paired transfers, self-transfers, and duplicate_candidate
  const analytics = (await db.query("SELECT personal_analytics(NULL, NULL, 'INR') AS res")).rows[0].res;
  assert.match(analytics.inflow, /^50000\.0*$/, 'Gross inflow should exclude paired 10000 internal transfer');
  assert.match(analytics.outflow, /^1650\.0*$/, 'Gross outflow should exclude paired 10000 transfer, 5000 self-transfer, and duplicate 450');
  assert.match(analytics.net_movement, /^48350\.0*$/);

  // 4. Test search_personal_transactions and export_transaction_snapshot exclude duplicate_candidate
  const searchRes = (await db.query('SELECT search_personal_transactions() AS res')).rows[0].res;
  assert.equal(searchRes.count, 6, 'search_personal_transactions should exclude the 1 duplicate_candidate row');

  const exportRes = (await db.query("SELECT export_transaction_snapshot($1, 'csv_export') AS res", [ws])).rows[0].res;
  assert.equal(exportRes.length, 6, 'export_transaction_snapshot should exclude the 1 duplicate_candidate row');

  // 5. Test IST scheduled export next_run_at (midnight Asia/Kolkata = 18:30 UTC previous day)
  const nextRun = (await db.query("SELECT (export_schedule_next_utc('daily', '2026-03-31'::date) AT TIME ZONE 'UTC')::text AS ts")).rows[0].ts;
  assert.equal(nextRun, '2026-03-31 18:30:00', '2026-04-01 00:00 IST must be 2026-03-31 18:30 UTC');

  console.log('PASS auto-transfer pairing, consolidated income/expense exclusion, unassigned duplicate detection, export deduplication, and IST schedule windows');
} finally {
  await db.close();
}
