import fs from 'node:fs';

export async function run(db,assert){
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.role','service_role',false)");
  await db.exec("alter table storage.objects add column created_at timestamptz default now()");
  // Older test fixtures omit production NOT NULL defaults for storage_path.
  await db.exec("update documents set storage_path=workspace_id::text||'/'||id::text||'/synthetic.csv' where storage_path is null");
  await db.exec(fs.readFileSync('supabase/migrations/20261015052233_successful_statement_source_cleanup.sql','utf8'));
  await db.exec(fs.readFileSync('supabase/migrations/20261012065000_qwen3_financial_finalization.sql','utf8'));
  const job='55555555-5555-4555-8555-555555555555';
  const target=(await db.query('select d.id,d.storage_path from documents d join processing_jobs j on j.document_id=d.id where j.id=$1',[job])).rows[0];
  assert(!!target,'synthetic lifecycle job exists');
  await db.query('delete from statement_source_cleanup where document_id=$1',[target.id]);
  await db.query("update processing_jobs set status='processing',worker_id='cleanup-worker',lease_until=now()+interval '6 minutes' where id=$1",[job]);
  await db.query("select prepare_processing_chunks($1,'cleanup-worker',2)",[job]);
  await db.query("update processing_chunks set status='completed',checkpoint='{}' where job_id=$1",[job]);
  await db.query("select prepare_processing_enrichment($1,'cleanup-worker',$2)",[job,'a'.repeat(64)]);
  await db.query("select save_processing_enrichment($1,'cleanup-worker',$2,0,'ciphertext','nonce')",[job,'a'.repeat(64)]);
  await db.query("insert into storage.objects(bucket_id,name) values('bank-statements',$1)",[target.storage_path]);
  const usage=JSON.stringify((await db.query('select * from document_usage where document_id=$1',[target.id])).rows);
  const row={transaction_date:'2026-10-15',merchant_raw:'SYNTHETIC SHOP',merchant_name:'Synthetic Shop',merchant_name_source:'raw',amount:'123.45',currency:'INR',direction:'debit',confidence:1,ai_confidence:1,ai_provider:'cloudflare_workers_ai',ai_model:'@cf/qwen/qwen3-30b-a3b-fp8'};
  const finalize="select finalize_processing_job($1,'cleanup-worker',2,$2,'{}') count";
  try{await db.query(finalize,[job,[{...row,amount:'bad'}]]);throw Error('unexpected success')}
  catch(error){assert(/invalid_financial_fields/.test(error.message),'invalid extraction fails closed');}
  assert((await db.query('select count(*)::int n from processing_chunks where job_id=$1',[job])).rows[0].n===2,'failed finalization retains recovery checkpoints');
  assert((await db.query('select count(*)::int n from statement_source_cleanup where document_id=$1',[target.id])).rows[0].n===0,'failed finalization cannot schedule source deletion');
  assert((await db.query(finalize,[job,[row]])).rows[0].count===1,'exact extracted transaction commits successfully');
  assert((await db.query('select count(*)::int n from processing_chunks where job_id=$1',[job])).rows[0].n===0,'successful commit purges raw OCR checkpoints');
  assert((await db.query('select count(*)::int n from processing_enrichment_batches where job_id=$1',[job])).rows[0].n===0,'successful commit purges encrypted AI checkpoints');
  await db.exec('set role authenticated');
  for(const sql of ['select * from statement_source_cleanup','select * from pending_statement_source_cleanup(null)',`select complete_statement_source_cleanup('${target.id}')`]){
    try{await db.exec(sql);throw Error('unexpected success')}
    catch(error){assert(/permission denied/.test(error.message),'cleanup path and RPC remain service-only');}
  }
  await db.exec('reset role;set role service_role');
  const pending=(await db.query('select * from pending_statement_source_cleanup($1)',[job])).rows;
  assert(pending.length===1&&pending[0].storage_path===target.storage_path,'committed cleanup intent survives worker interruption');
  try{await db.query('select complete_statement_source_cleanup($1)',[target.id]);throw Error('unexpected success')}
  catch(error){assert(/statement_source_cleanup_not_verified/.test(error.message),'storage metadata must confirm actual object removal before acknowledgment');}
  await db.exec('reset role');
  // Simulate Storage API deletion locally; production must use its object API.
  await db.query("delete from storage.objects where bucket_id='bank-statements' and name=$1",[target.storage_path]);
  await db.exec('set role service_role');
  await db.query('select complete_statement_source_cleanup($1)',[target.id]);
  await db.query('select complete_statement_source_cleanup($1)',[target.id]);
  await db.exec('reset role');
  assert(!!(await db.query('select source_deleted_at from documents where id=$1',[target.id])).rows[0].source_deleted_at,'verified deletion is recorded and repeated acknowledgment is safe');
  assert((await db.query('select amount::text amount from transactions where document_id=$1',[target.id])).rows[0].amount==='123.45','source deletion preserves canonical transaction values');
  assert(JSON.stringify((await db.query('select * from document_usage where document_id=$1',[target.id])).rows)===usage,'cleanup never refunds quota or changes page accounting');
  await db.query("insert into storage.objects(bucket_id,name,created_at) values('bank-statements','synthetic/expired-orphan.csv',now()-interval '2 days'),('bank-statements','synthetic/recent-orphan.csv',now()),('bank-statements',$1,now()-interval '2 days')",[target.storage_path]);
  await db.exec('set role service_role');
  const orphans=(await db.query('select * from pending_orphan_statement_sources()')).rows;
  assert(orphans.some(row=>row.storage_path==='synthetic/expired-orphan.csv'),'expired unreferenced originals are reconciled without reading their bytes');
  assert(!orphans.some(row=>row.storage_path==='synthetic/recent-orphan.csv'),'recent unreferenced transfers retain their recovery window');
  assert(!orphans.some(row=>row.storage_path===target.storage_path),'referenced documents are never selected as orphans');
  assert(!(await db.query('select statement_source_absent($1) absent',['synthetic/expired-orphan.csv'])).rows[0].absent,'orphan cleanup verification detects a still-present object');
  await db.exec('reset role');
  await db.exec(fs.readFileSync('supabase/migrations/20261015052447_source_deletion_policy_versions.sql','utf8'));
  const signup='c1000000-0000-4000-8000-000000000099';
  await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[signup,'synthetic-retention@example.test',{terms_accepted:true,terms_version:'2026-10-15',privacy_version:'2026-10-15',adult_confirmed:true}]);
  const acceptance=(await db.query('select terms_version,privacy_version,adult_confirmed from legal_acceptances where user_id=$1',[signup])).rows[0];
  assert(acceptance?.terms_version==='2026-10-15'&&acceptance?.privacy_version==='2026-10-15'&&acceptance.adult_confirmed,'signup records current deletion-policy versions without rewriting history');
  for(const signature of ['pending_statement_source_cleanup(uuid)','complete_statement_source_cleanup(uuid)','pending_orphan_statement_sources()','statement_source_absent(text)']){
    assert(!(await db.query('select has_function_privilege($1,$2,$3) allowed',['authenticated','public.'+signature,'EXECUTE'])).rows[0].allowed,'ordinary clients cannot invoke '+signature);
  }
}
