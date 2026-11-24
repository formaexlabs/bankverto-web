import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const source='a'.repeat(64);
const call='select public.finalize_cloudflare_statement_checkpoints($1,$2,$3,$4,$5,$6) as count';
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table documents(id uuid primary key,workspace_id uuid,source_sha256 text,status text,password_required boolean,error_code text,error_message text,extracted_at timestamptz,extraction_engine text,extraction_version text,processing_version text,extraction_pipeline_version text,statement_metadata jsonb);
    create table processing_jobs(id uuid primary key,document_id uuid,workspace_id uuid,status text,worker_id text,lease_until timestamptz,stage text,progress int,completed_at timestamptz,error_code text,error_message text,input_secret_ciphertext text,input_secret_nonce text,input_secret_expires_at timestamptz);
    create table processing_chunks(job_id uuid,document_id uuid,workspace_id uuid,status text,progress int,page_start int,page_end int,chunk_index int,checkpoint jsonb);
    create table transactions(document_id uuid,workspace_id uuid,payload jsonb);
    create function public.assert_financial_document_unlocked(uuid) returns void language plpgsql as $$ begin end $$;
    create function public.finalize_document_processing(doc uuid,wid uuid,pages integer,rows jsonb) returns int language plpgsql as $$
    begin
      insert into public.transactions select doc,wid,v from jsonb_array_elements(rows) v;
      return jsonb_array_length(rows);
    end $$;
    grant select,update on documents,processing_jobs to service_role;
    grant select on processing_chunks,transactions to service_role;
    grant insert on transactions to service_role;
  `);
  await db.exec(readFileSync('database/supabase/migrations/20261124134449_finalize_cloudflare_statement_checkpoints.sql','utf8'));
  for(const role of ['anon','authenticated','service_role']){
    const result=await db.query("select has_function_privilege($1,'public.finalize_cloudflare_statement_checkpoints(uuid,text,text,integer,jsonb,jsonb)','execute') as allowed",[role]);
    assert.equal(result.rows[0].allowed,role==='service_role');
    const probe=await db.query("select has_function_privilege($1,'public.cloudflare_statement_finalizer_ready()','execute') as allowed",[role]);
    assert.equal(probe.rows[0].allowed,role==='service_role');
  }
  const [workspace,document,job,foreign]=Array.from({length:4},()=>randomUUID());
  const worker='cloudflare-vision:'+randomUUID();
  await db.query("insert into documents(id,workspace_id,source_sha256,status) values($1,$2,$3,'processing')",[document,workspace,source]);
  await db.query("insert into processing_jobs(id,document_id,workspace_id,status,worker_id,lease_until) values($1,$2,$3,'processing',$4,now()+interval '10 minutes')",[job,document,workspace,worker]);
  assert.equal((await db.query('select public.cloudflare_statement_finalizer_ready() as ready')).rows[0].ready,true);
  const checkpoint=JSON.stringify({version:'gemma-page-v1',nonce:'a'.repeat(16),ciphertext:'b'.repeat(30)});
  await db.query("insert into processing_chunks select $1::uuid,$2::uuid,$3::uuid,'completed',100,n,n,n-1,$4::jsonb from generate_series(1,50)n",[job,document,workspace,checkpoint]);
  const rows=Array.from({length:10000},(_,i)=>({date:'2026-11-20',description:'Synthetic transaction',direction:'credit',amount:'1.0001',currency:'KWD',balance:null,page:Math.floor(i/200)+1,pageRow:i%200+1}));
  const args=[job,worker,source,50,JSON.stringify(rows),JSON.stringify({model:'cf/google/gemma-4-26b-a4b-it',currency:'KWD',opening_balance:'100.00',closing_balance:'500.00',opening_balance_source:'statement_label_model',closing_balance_source:'statement_label_model',opening_balance_check:'mismatch',closing_balance_check:'mismatch',net_change_check:'mismatch'})];
  await db.exec('set role service_role');
  await assert.rejects(db.query(call,[job,'cloudflare-vision:'+randomUUID(),...args.slice(2)]),/processing_lease_lost/);
  await assert.rejects(db.query(call,[job,worker,'b'.repeat(64),...args.slice(3)]),/source_checksum_mismatch/);
  await db.exec('reset role');
  await db.query("update processing_chunks set workspace_id=$1 where page_start=38",[foreign]);
  await db.exec('set role service_role');
  await assert.rejects(db.query(call,args),/page_checkpoint_incomplete/);
  await db.exec('reset role');
  await db.query("update processing_chunks set workspace_id=$1,status='processing' where page_start=38",[workspace]);
  await db.exec('set role service_role');
  await assert.rejects(db.query(call,args),/page_checkpoint_incomplete/);
  await db.exec('reset role');
  await db.exec("update processing_chunks set status='completed' where page_start=38");
  await db.exec('set role service_role');
  await assert.rejects(db.query(call,[...args.slice(0,4),JSON.stringify([...rows,rows[0]]),args[5]]),/invalid_cloudflare_statement/);
  const corrupt=rows.map((row,i)=>i===1?{...row,pageRow:1}:row);
  await assert.rejects(db.query(call,[...args.slice(0,4),JSON.stringify(corrupt),args[5]]),/invalid_cloudflare_source_position/);
  assert.equal((await db.query('select count(*)::int as n from transactions')).rows[0].n,0);
  assert.equal((await db.query(call,args)).rows[0].count,10000);
  assert.equal((await db.query("select sum((payload->>'amount')::numeric)::text as total from transactions")).rows[0].total,'10001.0000');
  assert.equal((await db.query("select statement_metadata->>'net_change_check' as state from documents where id=$1",[document])).rows[0].state,'mismatch');
  await assert.rejects(db.query(call,args),/processing_lease_lost/);
  console.log('PASS Cloudflare finalizer: service-only access, 50 checkpoints, 10,000 rows, tenant and lease fencing, exact amounts and replay rejection');
} finally {await db.close();}
