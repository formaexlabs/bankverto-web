import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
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

  await db.exec(`
    create schema auth;
    create schema storage;create table storage.objects(bucket_id text,name text,created_at timestamptz);
    create table exports(status text,expires_at timestamptz,storage_path text);
    create table format_support_uploads(status text,expires_at timestamptz,source_deleted_at timestamptz);
    create table source_cleanup_retries(bucket text,storage_path text);
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    alter table workspaces add column owner_id uuid;
    alter table documents add column uploaded_by uuid,add column storage_path text,add column source_deleted_at timestamptz,add column source_retention_hold boolean default false;
    alter table transactions add primary key(id),alter column transaction_date set not null;
    create table statement_source_cleanup(document_id uuid primary key,job_id uuid,storage_path text,created_at timestamptz default now(),
      reason text not null default 'completed' constraint statement_source_cleanup_reason_check check(reason in ('completed','recovery_expired')));
    create table processing_chunks(job_id uuid);create table processing_enrichment_batches(job_id uuid);
    create table document_review_signoffs(document_id uuid primary key,reopened_at timestamptz);
    create table audit_logs(workspace_id uuid,actor_id uuid,action text,entity_type text,entity_id uuid,metadata jsonb);
    create function source_cleanup_retry_due(text,text) returns boolean language sql as $$select true$$;
    create function can_manage_financial_workspace(uuid) returns boolean language sql as $$select exists(select 1 from public.workspaces where id=$1 and owner_id=auth.uid())$$;
    create function can_access_ca_document(uuid) returns boolean language sql as $$select false$$;
    create function get_document_review_state(uuid) returns jsonb language sql as $$select '{"signed_at":null,"period_locked":false}'::jsonb$$;
    create trigger successful_source_cleanup after insert or update of status on processing_jobs for each row execute function pg_catalog.suppress_redundant_updates_trigger();
    drop trigger successful_source_cleanup on processing_jobs;
  `);
  const migration=readdirSync('database/supabase/migrations').find(x=>x.endsWith('_graded_statement_review.sql'));
  await db.exec(readFileSync('database/supabase/migrations/'+migration,'utf8'));
  await db.exec('create trigger successful_source_cleanup after insert or update of status on processing_jobs for each row execute function schedule_successful_source_cleanup()');

  const job='11111111-1111-4111-8111-111111111111',doc='22222222-2222-4222-8222-222222222222',workspace='33333333-3333-4333-8333-333333333333';
  const owner='44444444-4444-4444-8444-444444444444',foreign='55555555-5555-4555-8555-555555555555';
  await db.query("insert into workspaces values($1,'personal',$2)",[workspace,owner]);
  await db.query("insert into documents(id,workspace_id,status,storage_path,uploaded_by) values($1,$2,'processing','private/source.csv',$3)",[doc,workspace,owner]);
  await db.query("insert into processing_jobs(id,document_id,workspace_id,status,worker_id,lease_until) values($1,$2,$3,'processing','worker',now()+interval '1 hour')",[job,doc,workspace]);
  const proof={ai_provider:'cloudflare_workers_ai',ai_model:'@cf/qwen/qwen3-30b-a3b-fp8',ai_confidence:0.9};
  const row={...proof,document_id:doc,workspace_id:workspace,statement_sequence:1,source_row:1,transaction_date:'2026-10-13',
   amount:'20.00',currency:'EUR',direction:'debit',description:'Verified purchase',merchant_raw:'Verified purchase',merchant_name:'Verified purchase',running_balance:'80.00'};
  const pending={...proof,document_id:doc,workspace_id:workspace,statement_sequence:2,source_row:2,transaction_date:null,
   amount:'5.00',currency:'EUR',direction:'credit',description:'Source refund',merchant_raw:'Source refund',merchant_name:'Source refund',
   running_balance:'85.00',review_required:true,review_fields:['transaction_date'],review_pending_fields:['transaction_date'],extraction_evidence:{missing_fields:['transaction_date']}};
  const metadata=rows=>({statement:{source_row_count:2,review_pending_rows:rows,ai_enrichment:{status:'completed'}}});
  const finalize=(rows=[row],draft=[pending],worker='worker')=>db.query('select finalize_processing_job_with_review($1,$2,1,$3,$4) n',[job,worker,rows,metadata(draft)]);
  await assert.rejects(()=>finalize([row],[pending],'stale'),/processing_lease_lost/);
  for(const patch of [{ai_provider:'other'},{ai_model:'other'},{ai_confidence:2},{amount:'1.23456'},{amount:'NaN'},{currency:'ZZZ'},
   {workspace_id:foreign},{statement_sequence:1},{direction:null,review_pending_fields:['transaction_date']},
   {transaction_date:'2026-10-14'},{review_required:false}])await assert.rejects(()=>finalize([row],[{...pending,...patch}]));
  await db.exec('set role authenticated');await assert.rejects(()=>finalize(),/permission denied/);await db.exec('reset role');
  await db.exec('set role service_role');assert.equal((await finalize()).rows[0].n,1);await db.exec('reset role');
  assert.equal((await db.query('select count(*)::int n from transactions')).rows[0].n,1);
  assert.equal((await db.query('select status from processing_jobs')).rows[0].status,'completed');
  assert.equal((await db.query('select count(*)::int n from pending_statement_source_cleanup(null)')).rows[0].n,0,'pending originals are retained');
  assert.equal((await db.query("select reason,not_before>now()+interval '6 days' held from statement_source_cleanup")).rows[0].reason,'review_pending');
  await assert.rejects(()=>db.query('insert into document_review_signoffs(document_id) values($1)',[doc]),/statement_review_rows_pending/);
  const complete=(date='2026-10-14')=>db.query('select complete_statement_review_row($1,2,$2,null,false,$3) id',[doc,date,'Checked original paper date']);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[foreign]);
  await assert.rejects(()=>complete(),/statement_review_access_denied/);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  await assert.rejects(()=>complete('2026-10-12'),/ledger_reconciliation_failed/);
  const existing=(await db.query('select id from transactions')).rows[0].id;
  const result=await complete();assert(result.rows[0].id);
  assert.equal((await db.query('select count(*)::int n from transactions')).rows[0].n,2);
  assert.equal((await db.query('select id from transactions where statement_sequence=1')).rows[0].id,existing,'existing IDs and linked work are preserved');
  assert.equal((await db.query('select statement_metadata->>\'review_pending_count\' n from documents')).rows[0].n,'0');
  assert.equal((await db.query('select count(*)::int n from pending_statement_source_cleanup(null)')).rows[0].n,1);
  await assert.rejects(()=>complete(),/review_row_already_completed/);
  await db.query('insert into document_review_signoffs(document_id) values($1)',[doc]);
  assert.equal((await db.query('select count(*)::int n from audit_logs')).rows[0].n,1);
  // A statement with no complete rows still completes without placeholders.
  const doc2='66666666-6666-4666-8666-666666666666',job2='77777777-7777-4777-8777-777777777777';
  await db.query("insert into documents(id,workspace_id,status,storage_path,uploaded_by) values($1,$2,'processing','private/all-pending.csv',$3)",[doc2,workspace,owner]);
  await db.query("insert into processing_jobs(id,document_id,workspace_id,status,worker_id,lease_until) values($1,$2,$3,'processing','worker',now()+interval '1 hour')",[job2,doc2,workspace]);
  const draft={...pending,document_id:doc2,statement_sequence:1,transaction_date:null,direction:null,amount:'1.2345',currency:'CLF',running_balance:'98.7655',review_pending_fields:['transaction_date','direction'],extraction_evidence:{missing_fields:['transaction_date','direction']}};
  const allMetadata={statement:{opening_balance:'100.0000',source_row_count:1,review_pending_rows:[draft],ai_enrichment:{status:'completed'}}};
  await db.exec('set role service_role');
  assert.equal((await db.query('select finalize_processing_job_with_review($1,$2,1,$3,$4) n',[job2,'worker',[],allMetadata])).rows[0].n,0);
  await db.exec('reset role');
  assert.equal((await db.query('select count(*)::int n from transactions where document_id=$1',[doc2])).rows[0].n,0);
  assert.equal((await db.query("select status from processing_jobs where id=$1",[job2])).rows[0].status,'completed');
  assert.equal((await db.query("select count(*)::int n from pending_statement_source_cleanup($1)",[job2])).rows[0].n,0);
  // Expiry is bounded, while an explicit retention hold still wins.
  await db.query("update statement_source_cleanup set not_before=now()-interval '1 second' where document_id=$1",[doc2]);
  assert.equal((await db.query("select count(*)::int n from pending_statement_source_cleanup($1)",[job2])).rows[0].n,1);
  await db.query('update documents set source_retention_hold=true where id=$1',[doc2]);
  assert.equal((await db.query("select count(*)::int n from pending_statement_source_cleanup($1)",[job2])).rows[0].n,0);
  assert.equal((await db.query("select source_cleanup_health()->>'pending_count' n")).rows[0].n,'1','held sources do not raise backlog alerts');
  await assert.rejects(()=>db.query('select complete_statement_review_row($1,1,$2,$3,false,$4)',[doc2,'2026-10-13','credit','Checked original direction']),/ledger_reconciliation_failed/,'a lone printed opening balance constrains human direction');
  const completed=await db.query('select complete_statement_review_row($1,1,$2,$3,false,$4) id',[doc2,'2026-10-13','debit','Confirmed printed year and debit section']);
  assert(completed.rows[0].id);
  assert.equal((await db.query('select amount::text amount,direction from transactions where document_id=$1',[doc2])).rows[0].amount,'1.2345');
  assert.equal((await db.query("select statement_metadata->>'verified_row_count' n from documents where id=$1",[doc2])).rows[0].n,'1');
  console.log('PASS graded finalization, mandatory AI, no placeholder transactions, lease/tenant fencing, review completion, signoff and seven-day source retention');

} finally {await db.close();}
