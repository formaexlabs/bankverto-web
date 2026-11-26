import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const directory = 'database/supabase/migrations/';
const file = readdirSync(directory).find(name => name.endsWith('_finalize_native_statement.sql'));
const checksum = 'a'.repeat(64);
const rows = [{transaction_date:'2026-11-20',description:'Synthetic',amount:'11.0001',
  direction:'debit',currency:'KWD',statement_sequence:1,review_required:true}];
const statement = 'select public.finalize_native_statement_with_balances($1,$2,$3,$4,$5,$6) as count';

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table workspaces(id uuid primary key, workspace_type text);
    create table documents(id uuid primary key, workspace_id uuid, source_sha256 text,
      status text, mime_type text, source_deleted_at timestamptz, password_required boolean,
      error_code text, error_message text, extracted_at timestamptz, extraction_engine text,
      processing_version text, extraction_pipeline_version text, statement_metadata jsonb);
    create table processing_jobs(id uuid primary key, document_id uuid, workspace_id uuid,
      status text, worker_id text, lease_until timestamptz, stage text, progress int,
      completed_at timestamptz, error_code text, error_message text, input_secret_ciphertext text,
      input_secret_nonce text, input_secret_expires_at timestamptz);
    create table transactions(id uuid default gen_random_uuid(),workSpace_id uuid,document_id uuid,payload jsonb);
    create table ca_reconciliation_items(workspace_id uuid,transaction_id uuid,status text,note text);
    create function public.assert_financial_document_unlocked(uuid,date default null) returns void
      language plpgsql as $$ begin end $$;
    create function public.finalize_document_processing(doc uuid,wid uuid,pages integer,rows jsonb) returns int
      language plpgsql as $$ begin
      assert pages=1;
      insert into public.transactions(workspace_id,document_id,payload) select wid,doc,v from jsonb_array_elements(rows) v;
      return jsonb_array_length(rows);
      end $$;
    grant select,update on documents,processing_jobs to service_role;
    grant select on workspaces,transactions to service_role;
    grant insert on transactions,ca_reconciliation_items to service_role;
  `);
  await db.exec(readFileSync(directory+file,'utf8'));
  await db.exec(readFileSync(directory+'20261124051913_native_worker_lease_alignment.sql','utf8'));

  await db.exec(readFileSync(directory+readdirSync(directory).find(name=>name.endsWith('_preserve_native_statement_balance_evidence.sql')),'utf8'));
  await db.exec(readFileSync(directory+readdirSync(directory).find(name=>name.endsWith('_native_balance_evidence_advisory.sql')),'utf8'));
  for(const role of ['anon','authenticated','service_role']){
    const res=await db.query("select has_function_privilege($1,'public.finalize_native_statement(uuid,text,text,text,jsonb)','execute') as allowed",[role]);
    assert.equal(res.rows[0].allowed,role==='service_role');
    assert.equal((await db.query("select has_function_privilege($1,'public.finalize_native_statement_with_balances(uuid,text,text,text,jsonb,jsonb)','execute') allowed",[role])).rows[0].allowed,role==='service_role');
  }
  const otherWorkspace=randomUUID();
  for(const kind of ['personal','ca']){
    const worker=(kind==='personal'?'groq-vision:':'cloudflare-vision:')+randomUUID();
    const [workspace,document,job]=Array.from({length:3},()=>randomUUID());
    await db.query('insert into workspaces values ($1,$2)',[workspace,kind]);
    await db.query("insert into documents(id,workspace_id,source_sha256,status,mime_type,statement_metadata) values($1,$2,$3,'processing','application/x-mt940','{\"opening_balance\":\"999\"}')",[document,workspace,checksum]);
    await db.query("insert into processing_jobs values($1,$2,$3,'processing',$4,now()+interval '5 minutes')",[job,document,otherWorkspace,worker]);
    await db.exec('set role service_role');
    const balances={currency:'KWD',opening_balance:'0.0000',closing_balance:'-11.0002'};
    const args=[job,worker,checksum,'mt940',JSON.stringify(rows),JSON.stringify(balances)];
    await assert.rejects(db.query(statement,args),/source_checksum_mismatch/);
    await db.query('update processing_jobs set workspace_id=$1 where id=$2',[workspace,job]);
    await assert.rejects(db.query(statement,[job,worker,'b'.repeat(64),'mt940',args[4],args[5]]),/source_checksum_mismatch/);
    await assert.rejects(db.query(statement,[job,worker,checksum,'ofx',args[4],args[5]]),/unsupported_native_statement_format/);
    await assert.rejects(db.query(statement,[job,worker,checksum,'mt940',JSON.stringify([{...rows[0],amount:'0.12345'}]),args[5]]),/invalid_native_statement_rows/);
    for(const patch of [{currency:'USD'},{opening_balance:0},{opening_balance:'0.12345'},{unexpected:'x'}])await assert.rejects(db.query(statement,[...args.slice(0,5),JSON.stringify({...balances,...patch})]),/invalid_native_balance_evidence/);
    assert.equal((await db.query('select count(*)::int n from transactions where document_id=$1',[document])).rows[0].n,0);
    assert.equal((await db.query(statement,args)).rows[0].count,1);
    const meta=(await db.query('select statement_metadata from documents where id=$1',[document])).rows[0].statement_metadata;
    assert.equal(meta.opening_balance,'0.0000');assert.equal(meta.closing_balance,'-11.0002');assert.equal(meta.net_change_check,'unavailable');assert.equal(meta.opening_balance_check,'unverifiable');assert.equal(meta.closing_balance_check,'unverifiable');assert.equal(meta.opening_balance_source,'native_statement_label');
    await assert.rejects(db.query(statement,args),/processing_lease_lost/);
    const saved=await db.query('select workspace_id,payload from transactions where document_id=$1',[document]);
    assert.deepEqual(saved.rows,[{workspace_id:workspace,payload:rows[0]}]);
    await db.exec('reset role');
    const reconciled=await db.query('select count(*)::int as n from ca_reconciliation_items where workspace_id=$1',[workspace]);
    assert.equal(reconciled.rows[0].n,kind==='ca'?1:0);
  }
  console.log('PASS native finalizer grants, tenant and lease fencing, atomic persistence with non-reconciling labels, exact amounts and rollback for invalid ledger data, and CA reconciliation');
} finally {await db.close();}
