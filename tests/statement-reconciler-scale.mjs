import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { reconcileStatementDeduplication } from '../lib/processing/statement-reconciler.ts';
import { stitchContinuationRows } from '../lib/processing/ledger-reconciliation.ts';
import {
  isIndependentTransactionLine,
  parseUniversalNarration,
  scrubCrossRowNarrationBleed,
} from '../lib/universal-narration-parser.ts';

function formatMoney(paise) {
  const neg = paise < 0;
  const abs = Math.abs(paise);
  return `${neg ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

test('1. 500-page, 5,000-transaction ledger reconciles in O(N) time without dropping rows', () => {
  const openingPaise = 10_000_000; // ₹100,000.00
  let bal = openingPaise;
  const rows = [];

  for (let i = 0; i < 5000; i++) {
    const page = Math.floor(i / 10) + 1; // 500 pages x 10 rows/page
    const isCredit = i % 7 === 0;
    const amtPaise = ((i % 97) + 1) * 125;
    bal = isCredit ? bal + amtPaise : bal - amtPaise;
    const day = String((i % 28) + 1).padStart(2, '0');
    const month = String((Math.floor(i / 28) % 12) + 1).padStart(2, '0');
    rows.push({
      transaction_date: `2026-${month}-${day}`,
      description: isCredit
        ? `NEFT/SBINH26${String(i).padStart(6, '0')}/CR/CLIENT ${i}`
        : `UPI/${String(400000000000 + i)}/DR/VENDOR ${i}`,
      amount: formatMoney(amtPaise),
      direction: isCredit ? 'credit' : 'debit',
      running_balance: formatMoney(bal),
      page,
      pageRow: (i % 10) + 1,
    });
  }

  const startMs = performance.now();
  const result = reconcileStatementDeduplication({
    rows,
    openingBalance: formatMoney(openingPaise),
    closingBalance: formatMoney(bal),
  });
  const elapsedMs = performance.now() - startMs;

  assert.equal(result.rows.length, 5000);
  assert.equal(result.stats.duplicatesRemoved, 0);
  assert.equal(result.stats.reconciled, true);
  assert.equal(result.stats.order, 'asc');
  assert.ok(elapsedMs < 1000, `Expected O(N) execution <1000ms for 5,000 rows, got ${elapsedMs.toFixed(1)}ms`);
});

test('2. Genuine same-day identical transactions (distinct balances/UTRs and round-trip balances) are preserved', () => {
  const rows = [
    {
      transaction_date: '2026-12-01',
      description: 'UPI/412345678901/DR/Starbucks Coffee',
      amount: '250.00',
      direction: 'debit',
      running_balance: '9750.00',
      page: 1,
      pageRow: 1,
    },
    {
      transaction_date: '2026-12-01',
      description: 'UPI/412345678902/DR/Starbucks Coffee',
      amount: '250.00',
      direction: 'debit',
      running_balance: '9500.00',
      page: 1,
      pageRow: 2,
    },
    // Round-trip identical balance: 9500 -> +250 -> 9750 -> -250 -> 9500!
    {
      transaction_date: '2026-12-01',
      description: 'UPI/412345678903/CR/Cashback Credit',
      amount: '250.00',
      direction: 'credit',
      running_balance: '9750.00',
      page: 1,
      pageRow: 3,
    },
    {
      transaction_date: '2026-12-01',
      description: 'UPI/412345678904/DR/Starbucks Coffee',
      amount: '250.00',
      direction: 'debit',
      running_balance: '9500.00',
      page: 1,
      pageRow: 4,
    },
  ];

  const result = reconcileStatementDeduplication({
    rows,
    openingBalance: '10000.00',
    closingBalance: '9500.00',
  });

  assert.equal(result.rows.length, 4);
  assert.equal(result.stats.duplicatesRemoved, 0);
  assert.equal(result.stats.reconciled, true);
});

test('3. 4x duplicated extraction passes & overlapping page chunks collapse to 1x and keep cleanest narration', () => {
  const canonicalRows = [
    {
      transaction_date: '2026-12-01',
      description: 'UPI/400011112222/DR/Zomato Ltd',
      amount: '450.00',
      direction: 'debit',
      running_balance: '9550.00',
      page: 1,
      pageRow: 1,
    },
    {
      transaction_date: '2026-12-02',
      description: 'NEFT/SBINH26009911/CR/ACME CONSULTING PVT LTD',
      amount: '5000.00',
      direction: 'credit',
      running_balance: '14550.00',
      page: 1,
      pageRow: 2,
    },
    {
      transaction_date: '2026-12-03',
      description: 'POS/SWIGGY INSTAMART/BANGALORE',
      amount: '320.00',
      direction: 'debit',
      running_balance: '14230.00',
      page: 2,
      pageRow: 1,
    },
  ];

  // Simulate noisy/bleeding + 4x overlapping extraction copies across retry passes
  const duplicated = [
    // Copy 1 (slightly noisier truncated copy of row 1)
    { ...canonicalRows[0], description: 'UPI/400011112222/DR/Zomato???', running_balance: '9550.00', page: 1, pageRow: 1 },
    // Copy 2 (clean narration)
    { ...canonicalRows[0], page: 1, pageRow: 2 },
    // Page overlap repeat of row 1 + row 2
    { ...canonicalRows[0], page: 2, pageRow: 1 },
    { ...canonicalRows[1], description: 'NEFT/SBINH26009911/CR/ACME', page: 1, pageRow: 3 },
    { ...canonicalRows[1], page: 2, pageRow: 2 },
    { ...canonicalRows[1], page: 3, pageRow: 1 },
    { ...canonicalRows[1], page: 4, pageRow: 1 },
    // Copy 4 of row 3
    { ...canonicalRows[2], page: 2, pageRow: 3 },
    { ...canonicalRows[2], page: 3, pageRow: 2 },
    { ...canonicalRows[2], page: 4, pageRow: 2 },
    { ...canonicalRows[2], page: 4, pageRow: 3 },
  ];

  const result = reconcileStatementDeduplication({
    rows: duplicated,
    openingBalance: '10000.00',
    closingBalance: '14230.00',
  });

  assert.equal(result.rows.length, 3);
  assert.equal(result.stats.duplicatesRemoved, 8);
  assert.equal(result.stats.reconciled, true);
  assert.equal(result.rows[0].description, 'UPI/400011112222/DR/Zomato Ltd');
  assert.equal(result.rows[1].description, 'NEFT/SBINH26009911/CR/ACME CONSULTING PVT LTD');
  assert.equal(result.rows[2].description, 'POS/SWIGGY INSTAMART/BANGALORE');
});

test('4. Anti-bleed line stitching guard & cross-row bleed scrubber isolate adjacent rows before naming', () => {
  // 4a. Never merge lines that carry their own date, amount/balance column, or distinct UTR reference
  assert.equal(
    isIndependentTransactionLine('2026-12-04 NEFT TRANSFER TO BETA 500.00 DR'),
    true,
  );
  assert.equal(
    isIndependentTransactionLine('PAYMENT REF 998877665544   1,250.00 CR   15,000.00'),
    true,
  );
  assert.equal(
    isIndependentTransactionLine('UTR: HDFC998877665544 ACME TRADERS', {
      description: 'NEFT/SBIN112233445566/Supplier A',
    }),
    true,
  );
  // Legitimate continuation fragment (no date, no amount, no balance, no distinct UTR) MAY stitch
  assert.equal(
    isIndependentTransactionLine('BROKEN EXISTING TERM DEPOSIT', {
      description: 'NEFT - SWEEP TRANSFER FROM',
    }),
    false,
  );

  // Orphan stitching preserves legitimate wrapped continuation while keeping distinct-UTR lines separate
  const stitched = stitchContinuationRows([
    {
      transaction_date: '2026-12-01',
      description: 'NEFT - SWEEP TRANSFER FROM',
      amount: '25000.00',
      direction: 'credit',
      running_balance: null,
      page: 1,
    },
    {
      transaction_date: null,
      description: 'BROKEN EXISTING TERM DEPOSIT',
      amount: null,
      direction: null,
      running_balance: '50000.00',
      page: 2,
    },
    {
      transaction_date: null,
      description: 'UTR HDFC998877665544 ACME',
      amount: null,
      direction: null,
      running_balance: null,
      page: 2,
    },
  ]);
  // Row 2 stitched cleanly into Row 1; Row 3 does not carry conflicting UTR with Row 1 since Row 1 had no UTR, wait:
  // If Row 1 had its own UTR, Row 3 is NOT stitched:
  const stitchedDistinctUtr = stitchContinuationRows([
    {
      transaction_date: '2026-12-01',
      description: 'NEFT/SBIN112233445566/Supplier A',
      amount: '1000.00',
      direction: 'debit',
      running_balance: '9000.00',
      page: 1,
    },
    {
      transaction_date: null,
      description: 'UTR HDFC998877665544 Supplier B',
      amount: null,
      direction: null,
      running_balance: null,
      page: 1,
    },
  ]);
  assert.equal(stitchedDistinctUtr.length, 2);
  assert.equal(stitchedDistinctUtr[0].description, 'NEFT/SBIN112233445566/Supplier A');
  assert.equal(stitched.length, 1);

  // 4b. Cross-row bleed scrubber strips Row N+1 leaked suffix from Row N before classification
  const bledRows = [
    {
      transaction_date: '2026-12-01',
      description: 'POS/STARBUCKS COFFEE INT.PD:01-11-2025 TO 31-12-2025 INTEREST CREDITED',
      merchant_raw: 'POS/STARBUCKS COFFEE INT.PD:01-11-2025 TO 31-12-2025 INTEREST CREDITED',
      amount: '450.00',
      direction: 'debit',
      running_balance: '49550.00',
      page: 1,
      pageRow: 1,
    },
    {
      transaction_date: '2026-12-02',
      description: 'INT.PD:01-11-2025 TO 31-12-2025 INTEREST CREDITED',
      merchant_raw: 'INT.PD:01-11-2025 TO 31-12-2025 INTEREST CREDITED',
      amount: '412.00',
      direction: 'credit',
      running_balance: '49962.00',
      page: 2,
      pageRow: 1,
    },
  ];

  const parsedBefore = parseUniversalNarration(bledRows[0].description, 'debit', 'personal');
  assert(parsedBefore?.counterparty?.toLowerCase().includes('interest'));
  const scrubbed = scrubCrossRowNarrationBleed(bledRows);
  assert.equal(scrubbed[0].description, 'POS/STARBUCKS COFFEE');
  const parsedRow0 = parseUniversalNarration(scrubbed[0].description, 'debit', 'personal');
  assert.equal(parsedRow0?.counterparty, 'Starbucks Coffee');
  assert.equal(parsedRow0?.rail, 'card');
  assert.equal(parsedRow0?.title, 'Starbucks Coffee (Card)');
});

test('5. PGlite atomic lock + (document_id, row_fingerprint) idempotency prevents chunk retry duplicates while keeping twin purchases', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE TYPE public.transaction_direction AS ENUM ('debit', 'credit');
      CREATE FUNCTION public.is_valid_iso_date(v text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
        SELECT v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      $$;
      CREATE TABLE public.workspaces(id uuid primary key, workspace_type text default 'personal');
      CREATE TABLE public.documents(
        id uuid primary key, workspace_id uuid, source_sha256 text, status text, page_count int,
        password_required boolean, error_code text, error_message text, extracted_at timestamptz,
        extraction_engine text, extraction_version text, processing_version text, extraction_pipeline_version text,
        statement_metadata jsonb default '{}'::jsonb
      );
      CREATE TABLE public.processing_jobs(
        id uuid primary key, document_id uuid, workspace_id uuid, status text, worker_id text,
        lease_until timestamptz, stage text, progress int, completed_at timestamptz,
        error_code text, error_message text, input_secret_ciphertext text,
        input_secret_nonce text, input_secret_expires_at timestamptz
      );
      CREATE TABLE public.processing_chunks(
        job_id uuid, document_id uuid, workspace_id uuid, status text, progress int,
        page_start int, page_end int, chunk_index int, checkpoint jsonb
      );
      CREATE TABLE public.categories(id uuid primary key, workspace_id uuid, name text);
      CREATE TABLE public.ca_reconciliation_items(workspace_id uuid, transaction_id uuid, status text, note text, primary key(workspace_id, transaction_id));
      CREATE TABLE public.transactions(
        id uuid primary key default gen_random_uuid(),
        document_id uuid, workspace_id uuid, transaction_date date, value_date date, transaction_time text,
        bank_reference text, running_balance numeric, statement_sequence integer,
        merchant_raw text, merchant_name text, merchant_name_source text, merchant_name_confidence numeric,
        merchant_name_incomplete boolean, merchant_name_evidence text, description text,
        amount numeric, currency text, direction public.transaction_direction, category_id uuid,
        category_source text, category_confidence numeric, category_review_required boolean,
        category_rationale text, confidence numeric, source_page integer, source_row integer,
        source_serial text, source_bbox jsonb, extraction_evidence jsonb,
        financial_confidence numeric, narration_confidence numeric, review_fields text[],
        review_required boolean, transaction_type text, transaction_label text, payment_rail text,
        identity_type text, recurring boolean, subscription boolean, duplicate_candidate boolean,
        ai_confidence numeric, ai_provider text, ai_model text,
        processing_version text, extraction_pipeline_version text
      );
      CREATE FUNCTION public.enforce_document_page_quota(uuid, integer) RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
      CREATE FUNCTION public.assert_financial_document_unlocked(uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
    `);

    const sql = fs.readFileSync(
      'database/supabase/migrations/20261213130130_atomic_statement_finalizer_and_row_fingerprint.sql',
      'utf8',
    );
    await db.exec(sql);

    const wsId = randomUUID();
    const docId = randomUUID();
    const sha = 'a'.repeat(64);
    await db.query("INSERT INTO public.workspaces(id, workspace_type) VALUES ($1, 'personal')", [wsId]);
    await db.query(
      "INSERT INTO public.documents(id, workspace_id, source_sha256, status, page_count) VALUES ($1, $2, $3, 'completed', 2)",
      [docId, wsId, sha],
    );

    // Pre-existing duplicate junk rows from a crashed/raced run should be wiped by finalize_document_processing
    await db.query(
      "INSERT INTO public.transactions(document_id, workspace_id, transaction_date, merchant_raw, description, amount, currency, direction, statement_sequence) VALUES ($1, $2, '2026-12-01', 'Stale', 'Stale', 100, 'INR', 'debit', 1)",
      [docId, wsId],
    );

    const initialRows = [
      {
        transaction_date: '2026-12-01',
        description: 'Starbucks Coffee',
        merchant_raw: 'Starbucks Coffee',
        amount: '250.00',
        direction: 'debit',
        currency: 'INR',
        running_balance: '9750.00',
        statement_sequence: 1,
        row_fingerprint: 'fp_coffee_1',
      },
      {
        transaction_date: '2026-12-01',
        description: 'Starbucks Coffee',
        merchant_raw: 'Starbucks Coffee',
        amount: '250.00',
        direction: 'debit',
        currency: 'INR',
        running_balance: '9500.00',
        statement_sequence: 2,
        row_fingerprint: 'fp_coffee_2',
      },
    ];

    await db.query('SELECT public.finalize_document_processing($1, $2, $3, $4)', [
      docId,
      wsId,
      2,
      JSON.stringify(initialRows),
    ]);

    let countRes = await db.query('SELECT count(*)::int AS n FROM public.transactions WHERE document_id = $1', [docId]);
    assert.equal(countRes.rows[0].n, 2, 'stale row replaced cleanly; both twin coffees inserted');

    // Subsequent chunk write + retried chunk call with identical row_fingerprint must not duplicate!
    const chunkRows = [
      {
        date: '2026-12-02',
        description: 'Swiggy Instamart',
        amount: '410.00',
        direction: 'debit',
        balance: '9090.00',
        currency: 'INR',
        page: 2,
        pageRow: 1,
        statement_sequence: 3,
        row_fingerprint: 'fp_swiggy_3',
      },
    ];

    await db.query('SELECT public.append_statement_transactions_chunk($1, $2, $3, $4, $5)', [
      docId,
      wsId,
      sha,
      JSON.stringify(chunkRows),
      2,
    ]);
    await db.query('SELECT public.append_statement_transactions_chunk($1, $2, $3, $4, $5)', [
      docId,
      wsId,
      sha,
      JSON.stringify(chunkRows),
      2,
    ]);

    countRes = await db.query('SELECT count(*)::int AS n FROM public.transactions WHERE document_id = $1', [docId]);
    assert.equal(countRes.rows[0].n, 3, 'retried chunk call stays strictly idempotent (3 rows total)');
  } finally {
    await db.close();
  }
});
