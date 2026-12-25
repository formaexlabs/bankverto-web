import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const migration = readFileSync('database/supabase/migrations/20261221043832_native_statement_tier1_labels.sql', 'utf8');
const W = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const JOB = '33333333-3333-4333-8333-333333333333', DOC = '44444444-4444-4444-8444-444444444444';
const CAT_OWN = '55555555-5555-4555-8555-555555555555', CAT_SHARED = '66666666-6666-4666-8666-666666666666', CAT_FOREIGN = '77777777-7777-4777-8777-777777777777';
const label = (seq, extra = {}) => ({statement_sequence: seq, merchant_name: null, merchant_name_source: null, transaction_label: null,
  payment_rail: null, category_id: null, category_source: null, category_confidence: null, category_review_required: null, category_rationale: null, ...extra});

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table processing_jobs(id uuid primary key, workspace_id uuid, document_id uuid);
    create table categories(id uuid primary key, workspace_id uuid);
    create table transactions(id serial primary key, workspace_id uuid, document_id uuid, statement_sequence int, merchant_name text,
      merchant_name_source text, transaction_label text, payment_rail text, category_id uuid, category_source text,
      category_confidence numeric, category_review_required boolean, category_rationale text);
    -- Stand-in for the real finalizer: inserts the rows unlabelled, exactly as finalize_native_statement does.
    create function public.finalize_native_statement_with_balances(p_job_id uuid, p_worker_id text, p_source_sha256 text, p_format text, p_rows jsonb, p_balances jsonb)
      returns integer language plpgsql as $$ declare n int; begin
        insert into public.transactions(workspace_id, document_id, statement_sequence, merchant_name, merchant_name_source)
          select j.workspace_id, j.document_id, (r.value->>'statement_sequence')::int, nullif(r.value->>'merchant_name',''), nullif(r.value->>'merchant_name_source','')
          from jsonb_array_elements(p_rows) r, public.processing_jobs j where j.id = p_job_id;
        get diagnostics n = row_count; return n; end $$;
    insert into processing_jobs values('${JOB}','${W}','${DOC}');
    insert into categories values('${CAT_OWN}','${W}'),('${CAT_SHARED}',null),('${CAT_FOREIGN}','${OTHER}');
  `);
  await db.exec(migration);

  const rows = [{statement_sequence: 1}, {statement_sequence: 2}, {statement_sequence: 3, merchant_name: 'Existing Shop', merchant_name_source: 'manual'}, {statement_sequence: 4}];
  const labels = [
    label(1, {merchant_name: 'Swiggy', merchant_name_source: 'deterministic', transaction_label: 'UPI payment', payment_rail: 'upi',
      category_id: CAT_OWN, category_source: 'deterministic', category_confidence: 0.9, category_review_required: false, category_rationale: 'known merchant'}),
    label(2, {merchant_name: 'Rent', merchant_name_source: 'workspace_rule', category_id: CAT_FOREIGN, category_source: 'rule', category_confidence: 1}),
    label(3, {merchant_name: 'Overwrite Attempt', merchant_name_source: 'deterministic', category_id: CAT_SHARED, category_source: 'deterministic', category_confidence: 0.8}),
    label(4, {merchant_name: 'Bad Source', merchant_name_source: 'made_up', category_id: CAT_OWN, category_source: 'made_up'}),
  ];
  const saved = (await db.query('select public.finalize_native_statement_with_labels($1,$2,$3,$4,$5,$6,$7) as n',
    [JOB, 'w', 'a'.repeat(64), 'csv', JSON.stringify(rows), JSON.stringify({}), JSON.stringify(labels)])).rows[0].n;
  assert.equal(saved, 4, 'returns the finalizer row count');
  const t = Object.fromEntries((await db.query('select * from transactions order by statement_sequence')).rows.map(r => [r.statement_sequence, r]));
  assert.equal(t[1].merchant_name, 'Swiggy'); assert.equal(t[1].transaction_label, 'UPI payment'); assert.equal(t[1].payment_rail, 'upi');
  assert.equal(t[1].category_id, CAT_OWN); assert.equal(t[1].category_source, 'deterministic'); assert.equal(t[1].category_review_required, false);
  assert.equal(t[2].merchant_name, 'Rent'); assert.equal(t[2].merchant_name_source, 'workspace_rule');
  assert.equal(t[2].category_id, null, 'a category from another workspace is never applied');
  assert.equal(t[3].merchant_name, 'Existing Shop', 'an existing name is never overwritten');
  assert.equal(t[3].merchant_name_source, 'manual');
  assert.equal(t[3].category_id, CAT_SHARED, 'a shared default category is allowed on an empty category');
  assert.equal(t[4].merchant_name, null, 'a label with an unknown source is ignored rather than failing the statement');

  await assert.rejects(db.query('select public.finalize_native_statement_with_labels($1,$2,$3,$4,$5,$6,$7)',
    [JOB, 'w', 'a'.repeat(64), 'csv', '[]', '{}', '{"not":"an array"}']), /invalid_native_row_labels/);
  // Calling without labels is valid, so the new function is safe to adopt before every caller sends them.
  await db.exec(`delete from transactions`);
  assert.equal((await db.query('select public.finalize_native_statement_with_labels($1,$2,$3,$4,$5,$6) as n',
    [JOB, 'w', 'a'.repeat(64), 'csv', JSON.stringify(rows), '{}'])).rows[0].n, 4);
  console.log('PASS native statements get deterministic labels in the completing transaction');
} finally {
  await db.close();
}
