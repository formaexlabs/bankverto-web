import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const migration = readFileSync('database/supabase/migrations/20261213050000_backend_pipeline_hardening.sql', 'utf8');

const u1 = '11111111-1111-4111-8111-000000000001';
const wsPersonal = '11111111-1111-4111-8111-000000000011';
const wsCa = '11111111-1111-4111-8111-000000000012';
const doc1 = '11111111-1111-4111-8111-000000000101';
const docFailed = '11111111-1111-4111-8111-000000000102';
const docCa = '11111111-1111-4111-8111-000000000103';
const job1 = '11111111-1111-4111-8111-000000000201';
const jobFailed = '11111111-1111-4111-8111-000000000202';
const jobCa = '11111111-1111-4111-8111-000000000203';
const planPersonalFree = '11111111-1111-4111-8111-000000000301';
const planCaFree = '11111111-1111-4111-8111-000000000302';
const workerId = 'cloudflare-vision:11111111-1111-4111-8111-000000000999';
const sha1 = 'a'.repeat(64);
const shaCa = 'b'.repeat(64);

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema if not exists auth;
    create or replace function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub', true)::uuid $$;
    create type public.transaction_direction as enum ('debit','credit');
    create table public.profiles(id uuid primary key, role text default 'user');
    create table public.workspaces(id uuid primary key, owner_id uuid, workspace_type text);
    create table public.billing_plans(id uuid primary key, code text, name text, family text, active boolean default true, upload_limit integer, page_limit integer, created_at timestamptz default now());
    create table public.subscriptions(id uuid primary key default gen_random_uuid(), user_id uuid, workspace_id uuid, plan_id uuid, status text, current_period_end timestamptz, created_at timestamptz default now());
    create table public.documents(id uuid primary key, workspace_id uuid, uploaded_by uuid, status text, storage_path text, source_sha256 text, page_count integer, password_required boolean default false, error_code text, error_message text, extracted_at timestamptz, extraction_engine text, extraction_version text, processing_version text, extraction_pipeline_version text, source_retention_hold boolean default false, source_deleted_at timestamptz, statement_metadata jsonb default '{}'::jsonb);
    create table public.document_usage(document_id uuid primary key, workspace_id uuid, user_id uuid, period_start date, pages integer default 0, payg_pages integer default 0, quota_reset_at timestamptz);
    create table public.payg_credit_ledger(id uuid primary key default gen_random_uuid(), user_id uuid, workspace_id uuid, pages_delta integer, reason text, expires_at timestamptz);
    create table public.categories(id uuid primary key default gen_random_uuid(), workspace_id uuid, name text, kind text);
    create table public.transactions(id uuid primary key default gen_random_uuid(), document_id uuid, workspace_id uuid, transaction_date date, value_date date, transaction_time text, bank_reference text, running_balance numeric, statement_sequence integer, merchant_raw text, merchant_name text, merchant_name_source text, merchant_name_confidence numeric, merchant_name_incomplete boolean, merchant_name_evidence text, description text, manual_description text, amount numeric, currency text, direction public.transaction_direction, category_id uuid, category_source text, category_confidence numeric, category_review_required boolean, category_rationale text, confidence numeric, source_page integer, source_row integer, source_serial text, source_bbox jsonb, extraction_evidence jsonb, financial_confidence numeric, narration_confidence numeric, review_fields text[], review_required boolean, transaction_type text, transaction_label text, humanized_description text, humanized_source text, semantic_counterparty text, counterparty_name text, transaction_intent text, payment_rail text, identity_type text, purpose_context text, personal_cashflow_type text, personal_subcategory text, personal_is_subscription boolean, ca_voucher_type text, ca_tally_primary_group text, ca_suggested_ledger text, ca_compliance_tags text[], recurring boolean, subscription boolean, duplicate_candidate boolean, ai_confidence numeric, ai_provider text, ai_model text, semantic_model text, processing_version text, extraction_pipeline_version text);
    create table public.processing_jobs(id uuid primary key, document_id uuid, workspace_id uuid, status text, stage text, progress integer, worker_id text, lease_until timestamptz, recovery_expires_at timestamptz, recovery_expired_at timestamptz, completed_at timestamptz, error_code text, error_message text, input_secret_ciphertext text, input_secret_nonce text, input_secret_expires_at timestamptz);
    create table public.processing_chunks(id uuid primary key default gen_random_uuid(), job_id uuid, document_id uuid, workspace_id uuid, status text, progress integer, page_start integer, page_end integer, chunk_index integer, checkpoint jsonb);
    create table public.processing_enrichment_batches(job_id uuid);
    create table public.processing_partial_drafts(job_id uuid);
    create table public.statement_source_cleanup(document_id uuid primary key, job_id uuid, storage_path text, reason text);
    create table public.statement_semantic_dispatch(document_id uuid, dispatch_id uuid, state text, lease_until timestamptz);
    create table public.statement_semantic_ai_attempts(document_id uuid, source_sha256 text, batch_id uuid, statement_sequence integer, related_statement_sequence integer, completed_at timestamptz, skipped_at timestamptz);
    create table public.ca_reconciliation_items(workspace_id uuid, transaction_id uuid, status text, note text, unique(workspace_id, transaction_id));
    create function public.is_workspace_member(p_ws uuid) returns boolean language sql stable as $$ select true $$;
    create function public.assert_financial_document_unlocked(uuid) returns void language plpgsql as $$ begin end $$;
    create function public.statement_semantic_consent_valid(uuid) returns boolean language sql stable as $$ select true $$;
  `);

  await db.exec("insert into public.categories(name,kind) values ('Food & Dining','expense'),('Groceries','expense'),('Transfers','transfer'),('Income','income');");
  await db.query("insert into public.profiles values ($1,'user')", [u1]);
  await db.query("insert into public.workspaces values ($1,$2,'personal'),($3,$2,'ca')", [wsPersonal, u1, wsCa]);
  // Test non-zero Free default floor even if page_limit was 0 on personal_free!
  await db.query(
    "insert into public.billing_plans(id,code,name,family,active,upload_limit,page_limit) values ($1,'personal_free','Free','personal',true,5,0),($2,'ca_free','CA Free','ca',true,5,25)",
    [planPersonalFree, planCaFree],
  );
  const period = new Date().toISOString().slice(0, 7) + '-01';
  await db.query(
    "insert into public.documents(id,workspace_id,uploaded_by,status,storage_path,source_sha256,page_count) values ($1,$2,$3,'processing','p/1',$4,8),($5,$2,$3,'failed','p/2',$4,20),($6,$7,$3,'processing','p/3',$8,4)",
    [doc1, wsPersonal, u1, sha1, docFailed, docCa, wsCa, shaCa],
  );
  // Pre-seed document_usage including doc1 having 8 pages AND docFailed having 20 pages
  await db.query(
    "insert into public.document_usage(document_id,workspace_id,user_id,period_start,pages) values ($1,$2,$3,$4,8),($5,$2,$3,$4,20),($6,$7,$3,$4,0)",
    [doc1, wsPersonal, u1, period, docFailed, docCa, wsCa],
  );

  await db.exec(migration);

  // 1. Verify no double-counting of doc1 & exclusion of failed docFailed & Free floor 15
  await db.query('select public.enforce_document_page_quota($1, 8)', [doc1]);
  const quotaCheck = (await db.query('select public.check_document_page_quota($1, 10) as res', [doc1])).rows[0].res;
  assert.equal(quotaCheck.allowed, true);
  assert.equal(quotaCheck.limit, 15);
  assert.equal(quotaCheck.used, 0);
  await assert.rejects(() => db.query('select public.check_document_page_quota($1, 16)', [doc1]), /monthly_page_limit_reached/);

  // Verify get_statement_upload_allowance exposes pageLimit, pagesUsed, pagesRemaining
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [u1]);
  const allowance = (await db.query('select public.get_statement_upload_allowance($1) as res', [wsPersonal])).rows[0].res;
  assert.equal(allowance.pageLimit, 15);
  assert.equal(allowance.pagesUsed, 8);
  assert.equal(allowance.pagesRemaining, 7);

  // 2. Verify finalize_cloudflare_statement_checkpoints partitions invalid calendar date rows & persists Tier 1 fields cleanly
  await db.query(
    "insert into public.processing_jobs(id,document_id,workspace_id,status,worker_id,lease_until,recovery_expires_at,error_code) values ($1,$2,$3,'processing',$4,now()+interval '5 minutes',now()+interval '1 day',null), ($5,$6,$7,'awaiting_input',null,null,now()-interval '1 minute','password_required')",
    [job1, doc1, wsPersonal, workerId, jobFailed, docFailed, wsPersonal],
  );
  await db.query(
    "insert into public.processing_chunks(job_id,document_id,workspace_id,status,progress,page_start,page_end,chunk_index,checkpoint) values ($1,$2,$3,'completed',100,1,1,0,$4::jsonb)",
    [job1, doc1, wsPersonal, JSON.stringify({version: 'gemma-page-v1', nonce: '0123456789abcdef', ciphertext: 'a'.repeat(30)})],
  );
  const foodCatId = (await db.query("select id from public.categories where name='Food & Dining' limit 1")).rows[0].id;
  const savedRows = (
    await db.query(
      'select public.finalize_cloudflare_statement_checkpoints($1,$2,$3,$4,$5::jsonb,$6::jsonb) as n',
      [
        job1,
        workerId,
        sha1,
        1,
        JSON.stringify([
          {
            date: '2026-12-01',
            description: 'UPI/DR/421987654321/ZOMATO/zomato@okaxis',
            direction: 'debit',
            amount: '450.00',
            balance: '9550.00',
            page: 1,
            pageRow: 1,
            currency: 'INR',
            label: 'UPI Payment To Zomato',
            merchant_name: 'Zomato',
            payment_rail: 'upi',
            category_id: foodCatId,
            category_source: 'deterministic',
            category_confidence: 0.94,
            category_review_required: false,
          },
          {
            date: '2026-02-30', // Invalid calendar date -> safely partitioned into review_pending_rows instead of throwing 22008!
            description: 'BROKEN SWEEP CONTINUATION LINE',
            direction: 'credit',
            amount: '100.00',
            balance: null,
            page: 1,
            pageRow: 2,
            currency: 'INR',
            label: null,
          },
        ]),
        JSON.stringify({model: 'cf/gemma-4', currency: 'INR', net_change_check: 'matched'}),
      ],
    )
  ).rows[0].n;
  assert.equal(savedRows, 2);
  const txRow = (await db.query('select description, merchant_raw, merchant_name, transaction_label, category_id, payment_rail from public.transactions where document_id=$1', [doc1])).rows[0];
  assert.equal(txRow.description, 'UPI/DR/421987654321/ZOMATO/zomato@okaxis');
  assert.equal(txRow.merchant_raw, 'UPI/DR/421987654321/ZOMATO/zomato@okaxis');
  assert.equal(txRow.merchant_name, 'Zomato');
  assert.equal(txRow.transaction_label, 'UPI Payment To Zomato');
  assert.equal(txRow.category_id, foodCatId);
  assert.equal(txRow.payment_rail, 'upi');
  const docMeta = (await db.query('select statement_metadata from public.documents where id=$1', [doc1])).rows[0].statement_metadata;
  assert.equal(docMeta.review_pending_count, 1);

  // 3. Verify save_statement_semantic_batch preserves t.description & resolves food-and-dining when humanized_source IS NULL
  const dispId = '11111111-1111-4111-8111-000000000801';
  const batchId = '11111111-1111-4111-8111-000000000802';
  await db.query("insert into public.transactions(id,document_id,workspace_id,statement_sequence,merchant_raw,description,direction,amount,currency) values (gen_random_uuid(),$1,$2,2,'UPI/DR/999/SWIGGY','UPI/DR/999/SWIGGY','debit',300,'INR')", [doc1, wsPersonal]);
  await db.query("insert into public.statement_semantic_dispatch values ($1,$2,'running',now()+interval '5 minutes')", [doc1, dispId]);
  await db.query("insert into public.statement_semantic_ai_attempts values ($1,$2,$3,2,null,null,null)", [doc1, sha1, batchId]);
  const semSaved = (
    await db.query('select public.save_statement_semantic_batch($1,$2,$3,$4,$5::jsonb) as saved', [
      doc1,
      dispId,
      sha1,
      batchId,
      JSON.stringify([
        {
          sequence: 2,
          category_slug: 'food-and-dining',
          title: 'UPI Payment To Swiggy',
          counterparty: 'Swiggy',
          confidence: 0.93,
          payment_rail: 'upi',
        },
      ]),
    ])
  ).rows[0].saved;
  assert.equal(semSaved, 1);
  const swiggyRow = (await db.query('select description, merchant_name, transaction_label, category_id from public.transactions where document_id=$1 and statement_sequence=2', [doc1])).rows[0];
  assert.equal(swiggyRow.description, 'UPI/DR/999/SWIGGY');
  assert.equal(swiggyRow.merchant_name, 'Swiggy');
  assert.equal(swiggyRow.transaction_label, 'UPI Payment To Swiggy');
  assert.equal(swiggyRow.category_id, foodCatId);

  // 4. Verify expire_processing_recovery preserves expired_from_error_code = 'password_required'
  const expiredCount = (await db.query('select public.expire_processing_recovery(10, $1) as n', [jobFailed])).rows[0].n;
  assert.equal(expiredCount, 1);
  const expiredDoc = (await db.query('select status, error_code, statement_metadata from public.documents where id=$1', [docFailed])).rows[0];
  assert.equal(expiredDoc.status, 'failed');
  assert.equal(expiredDoc.error_code, 'recovery_window_expired');
  assert.equal(expiredDoc.statement_metadata.expired_from_error_code, 'password_required');

  console.log('PASS backend pipeline hardening DB tests');
} finally {
  await db.close();
}
