import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

// Exercise both real finalizers and the forward migration against PostgreSQL.
// Only the unrelated page quota function is stubbed in this isolated schema.
const db=new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table workspaces(id uuid primary key,workspace_type text);
    create table documents(id uuid primary key,workspace_id uuid,status text,password_required boolean,
      error_code text,error_message text,statement_metadata jsonb,extraction_engine text,
      extraction_version text,extraction_pipeline_version text,processing_version text,extracted_at timestamptz,page_count integer);
    create table processing_jobs(id uuid primary key,document_id uuid,workspace_id uuid,status text,
      worker_id text,lease_until timestamptz,stage text,progress integer,completed_at timestamptz,
      error_code text,error_message text,input_secret_ciphertext text,input_secret_nonce text,input_secret_expires_at timestamptz);
    create type transaction_direction as enum ('debit','credit');
    create table transactions(id uuid default gen_random_uuid(),document_id uuid,workspace_id uuid,
      amount numeric(20,4),running_balance numeric(18,4),currency text,confidence numeric,
      merchant_name_incomplete boolean,review_required boolean,category_review_required boolean,duplicate_candidate boolean,
      transaction_date date,value_date date,transaction_time text,bank_reference text,statement_sequence integer,
      merchant_raw text,merchant_name text,merchant_name_source text,merchant_name_confidence numeric,merchant_name_evidence text,description text,
      direction transaction_direction,category_id uuid,category_source text,category_confidence numeric,category_rationale text,
      source_page integer,source_row integer,source_serial text,source_bbox jsonb,extraction_evidence jsonb,
      financial_confidence numeric,narration_confidence numeric,review_fields text[],transaction_type text,transaction_label text,
      payment_rail text,identity_type text,recurring boolean,subscription boolean,ai_confidence numeric,ai_provider text,ai_model text,
      processing_version text,extraction_pipeline_version text);
    create table ca_reconciliation_items(workspace_id uuid,transaction_id uuid,status text,note text);
    create function enforce_document_page_quota(uuid,integer) returns void language plpgsql as $$ begin end $$;
  `);
  const history=readFileSync('database/supabase/migrations/20261006195924_statement_intelligence_v16.sql','utf8');
  await db.exec(history.slice(history.indexOf('create or replace function public.finalize_document_processing(')));
  const file=readdirSync('database/supabase/migrations').find(x=>x.endsWith('_phase1_financial_precision.sql'));
  await db.exec(readFileSync('database/supabase/migrations/'+file,'utf8'));
  const job='11111111-1111-4111-8111-111111111111',doc='22222222-2222-4222-8222-222222222222',workspace='33333333-3333-4333-8333-333333333333';
  await db.query("insert into workspaces values($1,'personal')",[workspace]);
  await db.query("insert into documents(id,workspace_id,status) values($1,$2,'processing')",[doc,workspace]);
  await db.query("insert into processing_jobs(id,document_id,workspace_id,status,worker_id,lease_until) values($1,$2,$3,'processing','worker',now()+interval '1 hour')",[job,doc,workspace]);
  const row={amount:'9999999999999999.9999',running_balance:'-9999999999999999.9999',currency:'CLF',direction:'debit',
    ai_provider:'cloudflare_workers_ai',ai_model:'@cf/qwen/qwen3-30b-a3b-fp8',ai_confidence:0.9};
  const finalize=(rows=[row],worker='worker')=>db.query('select finalize_processing_job($1,$2,1,$3,$4) n',[job,worker,rows,{}]);
  await assert.rejects(()=>finalize([row],'stale'),/processing_lease_lost/);
  for(const patch of [{amount:'1.23456'},{amount:'10000000000000000'},{amount:'-1'},{amount:'NaN'},
    {amount:'Infinity'},{amount:'1e2'},{amount:true},{amount:0.1},{amount:null},{amount:'1\n'},
    {running_balance:'10000000000000000'},{running_balance:'-10000000000000000'},
    {running_balance:'1.00001'},{running_balance:1},{currency:'ZZZ'},{direction:null}]) {
    await assert.rejects(()=>finalize([{...row,...patch}]),/invalid_financial_fields/);
  }
  await assert.rejects(()=>finalize([{...row,ai_provider:'other'}]),/required_ai_enrichment_missing/);
  assert.equal((await db.query('select count(*)::int n from transactions')).rows[0].n,0);
  await db.exec('set role authenticated');
  await assert.rejects(()=>finalize(),/permission denied/);
  await db.exec('reset role; set role service_role');
  assert.equal((await finalize()).rows[0].n,1);
  await db.exec('reset role');
  assert.deepEqual((await db.query('select amount::text a,running_balance::text b from transactions')).rows,
    [{a:row.amount,b:row.running_balance}]);
  assert.equal((await db.query('select status from processing_jobs')).rows[0].status,'completed');
  await assert.rejects(()=>finalize(),/processing_lease_lost/);
  for(const patch of [{amount:'0.0001',running_balance:null,currency:'XXX'},
    {amount:'1.2345',running_balance:'9999999999999999.9999',currency:'UYW',direction:'credit'}]) {
    await db.exec("update processing_jobs set status='processing',worker_id='worker',lease_until=now()+interval '1 hour'");
    assert.equal((await finalize([{...row,...patch}])).rows[0].n,1);
    assert.equal((await db.query('select amount::text a from transactions')).rows[0].a,patch.amount);
  }
  console.log('PASS exact numeric(20,4), financial rejection, mandatory AI, lease fencing and service-only finalization');
} finally {await db.close();}
