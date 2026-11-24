import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const fixture = 'database/supabase/migrations/';
const migration = readdirSync(fixture).find(file => file.endsWith('_finalize_cloudflare_statement.sql'));
const modelMigration = readdirSync(fixture).find(file => file.endsWith('_gemma_model_led_statement_import.sql'));
const groqMigration = readdirSync(fixture).find(file => file.endsWith('_groq_statement_vision.sql'));
const id = n => '11111111-1111-4111-8111-' + String(n).padStart(12, '0');
const sha = 'a'.repeat(64);
const worker = 'cloudflare-vision:' + id(1);
const rows = [
  {date:'2026-01-02',description:'Purchase',amount:'0.0999',direction:'debit',balance:'102.0002',page:1,pageRow:1},
  {date:'2026-01-01',description:'Credit',amount:'2.1000',direction:'credit',balance:'102.1001',page:2,pageRow:1},
];
const evidence = {currency:'KWD',opening:'100.0001',closing:'102.0002',debit:'0.0999',credit:'2.1000',
  debitCount:1,creditCount:1,printedOrder:'descending'};
const sql = 'select public.finalize_cloudflare_statement($1,$2,$3,$4,$5,$6) as count';

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.documents (
      id uuid primary key, workspace_id uuid not null, source_sha256 text not null, status text,
      password_required boolean, error_code text, error_message text, extracted_at timestamptz,
      extraction_engine text, extraction_version text, processing_version text,
      extraction_pipeline_version text, statement_metadata jsonb
    );
    create table public.processing_jobs (
      id uuid primary key, document_id uuid, workspace_id uuid, status text, worker_id text,
      lease_until timestamptz, stage text, progress integer, completed_at timestamptz, error_code text,
      error_message text, input_secret_ciphertext text, input_secret_nonce text, input_secret_expires_at timestamptz
    );
    create table public.document_processing_consents (notice_version text constraint document_processing_consents_notice_version_check check (notice_version is not null));
    create table public.ledger_fixture (document_id uuid, workspace_id uuid, pages integer, rows jsonb);
    create function public.assert_financial_document_unlocked(uuid) returns void
      language plpgsql as $$ begin end $$;
    create function public.finalize_document_processing(uuid,uuid,integer,jsonb) returns integer
      language plpgsql as $$ begin
      insert into public.ledger_fixture values ($1,$2,$3,$4);
      return jsonb_array_length($4);
      end $$;
    grant select, update on public.documents, public.processing_jobs to service_role;
    grant insert on public.ledger_fixture to service_role;
  `);
  await db.exec(readFileSync(fixture + migration, 'utf8'));
  await db.exec(readFileSync(fixture + modelMigration, 'utf8'));
  await db.exec(readFileSync(fixture + groqMigration, 'utf8'));
  await db.exec(readFileSync(fixture + '20261124051905_preserve_model_extracted_statement_balances.sql','utf8'));

  for (const role of ['anon', 'authenticated', 'service_role']) {
    const privilege = await db.query(
      "select has_function_privilege($1,'public.finalize_cloudflare_statement(uuid,text,text,integer,jsonb,jsonb)','execute') as allowed",
      [role],
    );
    assert.equal(privilege.rows[0].allowed, role === 'service_role');
  }

  async function seed(job, document, workspace) {
    await db.query("insert into public.documents(id,workspace_id,source_sha256,status) values($1,$2,$3,'processing')",
      [document, workspace, sha]);
    await db.query("insert into public.processing_jobs(id,document_id,workspace_id,status,worker_id,lease_until,input_secret_ciphertext) values($1,$2,$3,'processing',$4,now()+interval '10 minutes','encrypted')",
      [job, document, workspace, worker]);
  }
  const workspaces = [id(20), id(21)];
  for (const [i, workspace] of workspaces.entries()) {
    const job = id(i + 10), document = id(i + 30);
    await seed(job, document, workspace);
    await db.exec('set role service_role');
    const args = [job, worker, sha, 2, JSON.stringify(rows), JSON.stringify(evidence)];
    await assert.rejects(db.query(sql,[job, 'cloudflare-vision:'+id(9), ...args.slice(2)]), /processing_lease_lost/);
    await assert.rejects(db.query(sql,[...args.slice(0,2), 'b'.repeat(64), ...args.slice(3)]), /source_checksum_mismatch/);
    await assert.rejects(db.query(sql,[...args.slice(0,4),JSON.stringify([{...rows[0],page:3},rows[1]]),args[5]]),/invalid_cloudflare_source_position/);
    const modelRows = [{...rows[0],balance:null,currency:'KWD'}, {...rows[1],balance:null,currency:'USD'}];
    const modelArgs = [...args.slice(0,4),JSON.stringify(modelRows),JSON.stringify({verification:'model_extracted',currency:null})];
    assert.equal((await db.query(sql,i===0 ? args : modelArgs)).rows[0].count,2);
    await assert.rejects(db.query(sql,args), /processing_lease_lost/);
    await db.exec('reset role');
    const record = (await db.query('select * from public.ledger_fixture where document_id=$1',[document])).rows[0];
    assert.equal(record.workspace_id,workspace);
    assert.equal(record.pages,2);
    assert.equal(record.rows[0].amount,'0.0999');
    assert.equal(record.rows[0].merchant_raw,'Purchase');
    assert.equal(record.rows[0].review_required,true);
    assert.equal(record.rows[1].currency,i===0?'KWD':'USD');
    assert.equal(record.rows[0].transaction_label,null);
    const stored = (await db.query('select status,extraction_engine from public.documents where id=$1',[document])).rows[0];
    assert.deepEqual(stored,{status:'completed',extraction_engine:'cloudflare_workers_ai'});
    const finished = (await db.query('select status,input_secret_ciphertext from public.processing_jobs where id=$1',[job])).rows[0];
    assert.deepEqual(finished,{status:'completed',input_secret_ciphertext:null});
  }
  assert.equal((await db.query('select count(*)::int as count from public.ledger_fixture')).rows[0].count,2);
  const groqJob = id(42), groqDocument = id(43);
  await seed(groqJob,groqDocument,workspaces[0]);
  const groqSql = 'select public.finalize_groq_statement($1,$2,$3,$4,$5,$6) as count';
  const groqWorker = 'groq-vision:' + id(1);
  await db.query('update public.processing_jobs set worker_id=$1 where id=$2',[groqWorker,groqJob]);
  const args = [groqJob,groqWorker,sha,2,JSON.stringify(rows),JSON.stringify({model:'qwen/qwen3.8-27b',currency:'KWD',opening_balance:'100.0001',closing_balance:'102.0002',opening_balance_source:'statement_label_model',closing_balance_source:'statement_label_model',opening_balance_check:'matched',closing_balance_check:'matched',net_change_check:'matched'})];
  await db.exec('set role authenticated');
  await assert.rejects(db.query(groqSql,args),/permission denied/);
  await db.exec('reset role; set role service_role');
  await assert.rejects(db.query(groqSql,[...args.slice(0,5),JSON.stringify({model:'qwen/qwen3.8-27b',currency:'KWD',opening_balance:'not-an-amount'})]),/invalid_cloudflare_statement/);
  assert.equal((await db.query(groqSql,args)).rows[0].count,2);
  await db.exec('reset role');
  const provenance = await db.query('select extraction_engine,extraction_version from public.documents where id=$1',[groqDocument]);
  assert.deepEqual(provenance.rows,[{extraction_engine:'groq',extraction_version:'qwen/qwen3.8-27b'}]);
  const storedBalances=(await db.query('select statement_metadata from public.documents where id=$1',[groqDocument])).rows[0].statement_metadata;
  assert.equal(storedBalances.opening_balance,'100.0001');
  assert.equal(storedBalances.closing_balance,'102.0002');
  assert.equal(storedBalances.net_change_check,'matched');
  console.log('PASS Cloudflare and Groq finalizer service role, lease, checksum, exact ledger, tenant boundaries, and replay rejection');
} finally {
  await db.close();
}
