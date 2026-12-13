import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { hasValidFileMagicBytes, decodeBase64MagicBytes } from '../lib/upload-magic.ts';
import { reconcileStatementDeduplication } from '../lib/processing/statement-reconciler.ts';
import { createStatementVision, formatColumnLayoutHint } from '../lib/processing/workers-ai.mjs';

test('validates PDF, PNG, JPEG, WEBP magic bytes and rejects disguised files', () => {
  assert.equal(hasValidFileMagicBytes('application/pdf', Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34])), true);
  assert.equal(hasValidFileMagicBytes('application/pdf', Buffer.from('<html>not a pdf</html>')), false);

  assert.equal(hasValidFileMagicBytes('image/png', Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])), true);
  assert.equal(hasValidFileMagicBytes('image/png', Uint8Array.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00])), false);

  assert.equal(hasValidFileMagicBytes('image/jpeg', Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), true);
  assert.equal(hasValidFileMagicBytes('image/jpeg', Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d])), false);

  const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
  assert.equal(hasValidFileMagicBytes('image/webp', webp), true);
  assert.equal(hasValidFileMagicBytes('image/webp', Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20])), false);

  assert.equal(hasValidFileMagicBytes('text/csv', Buffer.from('date,description,amount\n')), true);
  const decoded = decodeBase64MagicBytes(Buffer.from('%PDF-1.7\n').toString('base64'));
  assert.ok(decoded && hasValidFileMagicBytes('application/pdf', decoded));
  assert.equal(decodeBase64MagicBytes('not-valid-base64!!!'), null);
});

test('reconciler detects same-date descending balance order, prioritizes Txn Date over Value Date, and normalizes CR suffix card rows', () => {
  const result = reconcileStatementDeduplication({
    openingBalance: '1000.00',
    closingBalance: '1850.00',
    rows: [
      {
        txn_date: '2026-11-15',
        transaction_date: '2026-11-16',
        value_date: '2026-11-17',
        description: 'CASHBACK CREDIT CARD PAYMENT',
        amount: '1,250.00 CR',
        direction: 'debit',
        running_balance: '1850.00 CR',
      },
      {
        txn_date: '2026-11-15',
        value_date: '2026-11-18',
        description: 'AMAZON RETAIL PURCHASE',
        amount: '400.00 DR',
        running_balance: '600.00 CR',
      },
    ],
  });

  assert.equal(result.stats.order, 'desc');
  assert.equal(result.stats.reconciled, true);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].transaction_date, '2026-11-15');
  assert.equal(result.rows[0].direction, 'credit');
  assert.equal(result.rows[0].amount, '1250.00');
  assert.equal(result.rows[1].direction, 'debit');
  assert.equal(result.rows[1].amount, '400.00');
});

test('workers-ai passes Page 1 column header layout without transaction rows to continuation pages', async (t) => {
  const seenPrompts = [];
  const env = {
    BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
    BANKVERTO_VISION_CLOUDFLARE_API_TOKEN: 'synthetic-token',
  };
  let call = 0;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    call++;
    const body = JSON.parse(init.body);
    seenPrompts.push(body.messages[0].content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'));
    if (call === 1) {
      return Response.json({
        success: true,
        result: {
          choices: [{
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                currency: 'INR',
                column_headers: ['Txn Date', 'Value Date', 'Particulars', 'Debit', 'Credit', 'Balance'],
                rows: [{ txn_date: '2026-11-01', value_date: '2026-11-02', narration: 'PAGE1 SECRET ROW', amount: '500.00 CR', balance: '1500.00' }],
              }),
            },
          }],
        },
      });
    }
    return Response.json({
      success: true,
      result: {
        choices: [{
          finish_reason: 'stop',
          message: {
            content: JSON.stringify({
              currency: 'INR',
              rows: [{ txn_date: '2026-11-03', narration: 'CONT ROW', amount: '100.00 DR', balance: '1400.00' }],
            }),
          },
        }],
      },
    });
  });

  const vision = createStatementVision(env);
  const img = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const p1 = await vision.extractPage(img, undefined, '', { pageNumber: 1, pageCount: 2 });
  assert.deepEqual(p1.columnLayout, ['Txn Date', 'Value Date', 'Particulars', 'Debit', 'Credit', 'Balance']);
  const hint = formatColumnLayoutHint(p1.columnLayout);
  assert.ok(hint.includes('Debit') && !hint.includes('PAGE1 SECRET ROW'));

  const p2 = await vision.extractPage(img, undefined, '', { pageNumber: 2, pageCount: 2, columnLayoutHint: hint });
  assert.equal(p2.rows[0][2], '-100.00');
  assert.ok(seenPrompts[1].includes('Page 1 Column Header Layout'));
  assert.ok(!seenPrompts[1].includes('PAGE1 SECRET ROW'));
});

test('SQL migration enforces multi-chunk rollback, pending page quota lock, and manual edit/deleted doc protection', async () => {
  const db = new PGlite();
  const baseSql = readFileSync('database/supabase/migrations/20261213050000_backend_pipeline_hardening.sql', 'utf8');
  const newSql = readFileSync('database/supabase/migrations/20261213151234_pipeline_atomicity_quota_lock_and_semantic_protection.sql', 'utf8');

  const u1 = '11111111-1111-4111-8111-000000000001';
  const wsPersonal = '11111111-1111-4111-8111-000000000011';
  const doc1 = '11111111-1111-4111-8111-000000000101';
  const docPending = '11111111-1111-4111-8111-000000000102';
  const docNew = '11111111-1111-4111-8111-000000000103';
  const job1 = '11111111-1111-4111-8111-000000000201';
  const dispatch1 = '11111111-1111-4111-8111-000000000301';
  const batch1 = '11111111-1111-4111-8111-000000000401';
  const planPersonalFree = '11111111-1111-4111-8111-000000000501';
  const sha1 = 'a'.repeat(64);
  const workerId = 'cloudflare-vision:11111111-1111-4111-8111-000000000999';

  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema if not exists auth;
      create or replace function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub', true)::uuid $$;
      create type public.transaction_direction as enum ('debit','credit');
      create table public.profiles(id uuid primary key, role text default 'user');
      create table public.workspaces(id uuid primary key, owner_id uuid, workspace_type text);
      create table public.workspace_members(workspace_id uuid, user_id uuid);
      create table public.ca_clients(id uuid primary key, workspace_id uuid, status text);
      create table public.ca_document_requests(id uuid primary key, workspace_id uuid, client_id uuid, status text);
      create table public.client_documents(document_id uuid, client_id uuid);
      create table public.billing_plans(id uuid primary key, code text, name text, family text, active boolean default true, upload_limit integer, page_limit integer, created_at timestamptz default now());
      create table public.subscriptions(id uuid primary key default gen_random_uuid(), user_id uuid, workspace_id uuid, plan_id uuid, status text, current_period_end timestamptz, created_at timestamptz default now());
      create table public.documents(id uuid primary key, workspace_id uuid, uploaded_by uuid, status text, storage_path text, original_filename text, mime_type text, byte_size bigint, source_sha256 text, page_count integer, password_required boolean default false, error_code text, error_message text, extracted_at timestamptz, extraction_engine text, extraction_version text, processing_version text, extraction_pipeline_version text, source_retention_hold boolean default false, source_deleted_at timestamptz, upload_expires_at timestamptz, upload_request_id uuid, statement_metadata jsonb default '{}'::jsonb);
      create table public.document_usage(document_id uuid primary key, workspace_id uuid, user_id uuid, period_start date, pages integer default 0, payg_pages integer default 0, quota_reset_at timestamptz);
      create table public.payg_credit_ledger(id uuid primary key default gen_random_uuid(), user_id uuid, workspace_id uuid, pages_delta integer, reason text, expires_at timestamptz);
      create table public.categories(id uuid primary key default gen_random_uuid(), workspace_id uuid, name text, kind text);
      create table public.transactions(id uuid primary key default gen_random_uuid(), document_id uuid, workspace_id uuid, transaction_date date, value_date date, transaction_time text, bank_reference text, running_balance numeric, statement_sequence integer, merchant_raw text, merchant_name text, merchant_name_source text, merchant_name_confidence numeric, merchant_name_incomplete boolean, merchant_name_evidence text, description text, manual_description text, amount numeric, currency text, direction public.transaction_direction, category_id uuid, category_source text, category_confidence numeric, category_review_required boolean, category_rationale text, confidence numeric, reviewed_at timestamptz, source_page integer, source_row integer, source_serial text, source_bbox jsonb, extraction_evidence jsonb, financial_confidence numeric, narration_confidence numeric, review_fields text[], review_required boolean, transaction_type text, transaction_label text, humanized_description text, humanized_source text, semantic_counterparty text, counterparty_name text, transaction_intent text, payment_rail text, identity_type text, purpose_context text, personal_cashflow_type text, personal_subcategory text, personal_is_subscription boolean, ca_voucher_type text, ca_tally_primary_group text, ca_suggested_ledger text, ca_compliance_tags text[], recurring boolean, subscription boolean, duplicate_candidate boolean, ai_confidence numeric, ai_provider text, ai_model text, semantic_model text, processing_version text, extraction_pipeline_version text);
      create table public.processing_jobs(id uuid primary key, document_id uuid, workspace_id uuid, status text, stage text, idempotency_key text, attempts integer, progress integer, worker_id text, lease_until timestamptz, recovery_expires_at timestamptz, recovery_expired_at timestamptz, completed_at timestamptz, error_code text, error_message text, input_secret_ciphertext text, input_secret_nonce text, input_secret_expires_at timestamptz);
      create table public.processing_chunks(id uuid primary key default gen_random_uuid(), job_id uuid, document_id uuid, workspace_id uuid, status text, progress integer, page_start integer, page_end integer, chunk_index integer, checkpoint jsonb);
      create table public.processing_enrichment_batches(job_id uuid);
      create table public.processing_partial_drafts(job_id uuid);
      create table public.statement_source_cleanup(document_id uuid primary key, job_id uuid, storage_path text, reason text);
      create table public.statement_semantic_dispatch(document_id uuid, dispatch_id uuid, state text, lease_until timestamptz, updated_at timestamptz);
      create table public.statement_semantic_ai_attempts(document_id uuid, source_sha256 text, batch_id uuid, statement_sequence integer, related_statement_sequence integer, completed_at timestamptz, skipped_at timestamptz);
      create table public.ca_reconciliation_items(workspace_id uuid, transaction_id uuid, status text, note text, unique(workspace_id, transaction_id));
      create table public.account_semantic_preferences(user_id uuid primary key, enabled boolean, notice_version text);
      create table public.document_processing_consents(document_id uuid, user_id uuid, notice_version text, primary key(document_id, user_id, notice_version));
      create schema if not exists storage;
      create table storage.objects(bucket_id text, name text);
      create schema if not exists private;
      create table private.processing_dispatch_tokens(job_id uuid, expires_at timestamptz);
      create function public.is_workspace_member(p_ws uuid) returns boolean language sql stable as $$ select true $$;
      create function public.can_access_ca_client(uuid) returns boolean language sql stable as $$ select true $$;
      create function public.assign_ca_document_client(uuid, uuid) returns void language plpgsql as $$ begin end $$;
      create function public.prepare_processing_dispatch(uuid) returns text language sql as $$ select 'tok' $$;
      create function public.prepare_consented_statement_upload(uuid,uuid,text,text,bigint,text,text,uuid,uuid) returns jsonb language sql as $$ select '{}'::jsonb $$;
      create function public.assert_financial_document_unlocked(uuid) returns void language plpgsql as $$ begin end $$;
      create function public.statement_semantic_consent_valid(uuid) returns boolean language sql stable as $$ select true $$;
    `);

    await db.exec("insert into public.categories(name,kind) values ('Groceries','expense'),('Transfers','transfer'),('Income','income');");
    await db.query("insert into public.profiles values ($1,'user')", [u1]);
    await db.query("insert into public.workspaces values ($1,$2,'personal')", [wsPersonal, u1]);
    await db.query("insert into public.billing_plans(id,code,name,family,active,upload_limit,page_limit) values ($1,'personal_free','Free','personal',true,10,15)", [planPersonalFree]);

    const period = new Date().toISOString().slice(0, 7) + '-01';
    await db.query(
      "insert into public.documents(id,workspace_id,uploaded_by,status,storage_path,source_sha256,page_count,extracted_at) values ($1,$2,$3,'completed','p/1',$4,2,now()), ($5,$2,$3,'uploaded','p/2',$4,10,null), ($6,$2,$3,'uploaded','p/3',$4,null,null)",
      [doc1, wsPersonal, u1, sha1, docPending, docNew],
    );
    await db.query(
      "insert into public.document_usage(document_id,workspace_id,user_id,period_start,pages,payg_pages) values ($1,$2,$3,$4,2,2)",
      [doc1, wsPersonal, u1, period],
    );
    await db.query(
      "insert into public.processing_jobs(id,document_id,workspace_id,status,stage,progress,completed_at,worker_id,lease_until) values ($1,$2,$3,'completed','completed',100,now(),$4,now()+interval '5 minutes')",
      [job1, doc1, wsPersonal, workerId],
    );

    const execStmt = baseSql.slice(
      0,
      baseSql.indexOf('CREATE OR REPLACE FUNCTION public.save_statement_semantic_batch'),
    );
    await db.exec(execStmt);
    // Apply our migration starting after prepare_account_consented_statement_upload / including check_document_page_quota & rollback
    await db.exec(newSql);

    // A) Pending concurrent upload (docPending = 10 pages) blocks docNew (6 pages > 15 cap)
    await assert.rejects(() => db.query('select public.check_document_page_quota($1, 6)', [docNew]), /monthly_page_limit_reached/);
    const ok = (await db.query('select public.check_document_page_quota($1, 3) as res', [docNew])).rows[0].res;
    assert.equal(ok.allowed, true);
    assert.equal(ok.used, 12);

    // B) Protect reviewed_at IS NOT NULL and category_source = 'manual' during semantic claim/save
    const groceriesId = (await db.query("select id from public.categories where name='Groceries'")).rows[0].id;
    await db.query(
      `insert into public.transactions(document_id,workspace_id,transaction_date,description,merchant_raw,amount,currency,direction,statement_sequence,category_source,reviewed_at)
       values
       ($1,$2,'2026-11-01','MANUAL ROW','MANUAL ROW',100,'INR','debit',1,'manual',null),
       ($1,$2,'2026-11-02','REVIEWED ROW','REVIEWED ROW',200,'INR','debit',2,null,now()),
       ($1,$2,'2026-11-03','AI ELIGIBLE ROW','ZEPTO',300,'INR','debit',3,null,null)`,
      [doc1, wsPersonal],
    );
    await db.query(
      "insert into public.statement_semantic_dispatch(document_id,dispatch_id,state,lease_until) values ($1,$2,'running',now()+interval '10 minutes')",
      [doc1, dispatch1],
    );

    const claimed = (await db.query('select public.claim_statement_semantic_context_batch($1,$2) as res', [doc1, dispatch1])).rows[0].res;
    assert.equal(claimed.rows.length, 1);
    assert.equal(claimed.rows[0].statement_sequence, 3);

    // Attempt to save proposals targeting manual row 1 and reviewed row 2 (even with pre-existing attempt rows)
    await db.query(
      "insert into public.statement_semantic_ai_attempts(document_id,source_sha256,batch_id,statement_sequence) values ($1,$2,$3,1),($1,$2,$3,2)",
      [doc1, sha1, batch1],
    );
    const savedCount = (await db.query('select public.save_statement_semantic_batch($1,$2,$3,$4,$5::jsonb) as n', [
      doc1, dispatch1, sha1, batch1,
      JSON.stringify([
        { sequence: 1, title: 'Overwritten', category: 'Groceries', category_slug: 'groceries', confidence: 0.95 },
        { sequence: 2, title: 'Overwritten', category: 'Groceries', category_slug: 'groceries', confidence: 0.95 },
      ]),
    ])).rows[0].n;
    assert.equal(savedCount, 0);

    // C) Rollback multi-chunk partial finalization wipes transactions, refunds PAYG, resets usage and document/job
    const rolled = (await db.query('select public.rollback_partial_statement_finalization($1,$2,$3) as ok', [doc1, wsPersonal, sha1])).rows[0].ok;
    assert.equal(rolled, true);
    assert.equal((await db.query('select count(*)::int c from public.transactions where document_id=$1', [doc1])).rows[0].c, 0);
    assert.equal((await db.query('select coalesce(sum(pages_delta),0)::int s from public.payg_credit_ledger where workspace_id=$1', [wsPersonal])).rows[0].s, 2);
    assert.equal((await db.query("select status from public.documents where id=$1", [doc1])).rows[0].status, 'failed');
    assert.equal((await db.query("select status from public.processing_jobs where document_id=$1", [doc1])).rows[0].status, 'failed');

    // D) Deleted document returns 0 / null cleanly from semantic RPCs
    await db.query('delete from public.documents where id=$1', [doc1]);
    assert.equal((await db.query('select public.claim_statement_semantic_context_batch($1,$2) as res', [doc1, dispatch1])).rows[0].res, null);
    assert.equal((await db.query('select public.save_statement_semantic_batch($1,$2,$3,$4,$5::jsonb) as n', [doc1, dispatch1, sha1, batch1, '[]'])).rows[0].n, 0);
    assert.ok(groceriesId);
  } finally {
    await db.close();
  }
});
