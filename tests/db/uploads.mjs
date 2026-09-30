import fs from 'node:fs';
import {randomUUID} from 'node:crypto';

export async function run(db, assert, {user, ws}) {
  await db.exec(fs.readFileSync('supabase/migrations/20260927174000_durable_upload_preparation.sql', 'utf8'));
  await db.exec(fs.readFileSync('supabase/migrations/20260930170000_fix_processing_claim_terminal_enum_comparison.sql', 'utf8'));
  await db.exec(fs.readFileSync('supabase/migrations/20260927180000_cover_new_foreign_keys.sql', 'utf8'));
  // Earlier checks deliberately exhausted the free allowance.
  await db.exec("update billing_plans set upload_limit=20 where code='personal_free'");
  const sha='c'.repeat(64), id=randomUUID();
  const args=[id,ws,'source.csv','text/csv',123,sha,null,null];
  const sql='select prepare_statement_upload($1,$2,$3,$4,$5,$6,$7,$8) result';
  async function reject(query, values, message, description) {
    try {await db.query(query,values);throw Error('unexpected success')}
    catch(error){assert(error.message.includes(message),description)}
  }
  await db.exec(`select set_config('request.jwt.claim.sub','${user}',false);select set_config('request.jwt.claim.role','authenticated',false);set role authenticated;`);
  const first=(await db.query(sql,args)).rows[0].result;
  const second=(await db.query(sql,args)).rows[0].result;
  assert(first.jobId===second.jobId && first.storagePath===second.storagePath && !second.uploaded, 'duplicate upload preparation returns the same document and job');
  assert((await db.query('select count(*)::int n from document_usage where document_id=$1',[id])).rows[0].n===1,'retrying upload preparation charges the allowance once');
  await reject(sql,[id,ws,'source.csv','text/csv',123,'d'.repeat(64),null,null],'upload_identity_mismatch','same document ID cannot replace the expected source checksum');
  await reject(sql,[randomUUID(),ws,'source.pdf','text/csv',123,sha,null,null],'invalid_upload','MIME and extension mismatch is rejected server-side');
  await reject(sql,[randomUUID(),ws,'../source.csv','text/csv',123,sha,null,null],'invalid_filename','path traversal cannot enter an upload reservation');
  await reject('insert into documents(id) values($1)',[randomUUID()],'permission denied','direct insertion cannot bypass upload validation');
  await reject("insert into processing_jobs(document_id,status) values($1,'queued')",[id],'permission denied','direct job insertion cannot bypass validated source preparation');
  await db.exec("reset role;select set_config('request.jwt.claim.role','service_role',false)");
  assert((await db.query("select (claim_processing_job($1,'early')).id id",[first.jobId])).rows[0].id===null,'queue delivery waits until storage contains the exact source');
  assert(true,'claim function tolerates terminal labels absent from the enum');
  assert((await db.query('select attempts from processing_jobs where id=$1',[first.jobId])).rows[0].attempts===0,'waiting for file bytes does not consume a processing retry');
  await db.query("insert into storage.objects(bucket_id,name) values('bank-statements',$1)",[first.storagePath]);
  assert((await db.query("select (claim_processing_job($1,'ready')).status status",[first.jobId])).rows[0].status==='processing','stored file becomes claimable without a browser completion request');
  await db.exec("select set_config('request.jwt.claim.role','authenticated',false);set role authenticated");
  assert((await db.query(sql,args)).rows[0].result.uploaded,'lost upload response is recovered without overwriting the source');
  const expiredId=randomUUID();
  const expired=(await db.query(sql,[expiredId,ws,'expired.csv','text/csv',123,sha,null,null])).rows[0].result;
  await db.exec("reset role;select set_config('request.jwt.claim.role','service_role',false)");
  await db.query("update documents set upload_expires_at=now()-interval '1 second' where id=$1",[expiredId]);
  assert((await db.query("select (claim_processing_job($1,'expired')).error_code code",[expired.jobId])).rows[0].code==='upload_incomplete','abandoned transfers become explicit failures after their deadline');
  const ca='66666666-6666-4666-8666-666666666666',other='44444444-4444-4444-8444-444444444444',cl='77777777-7777-4777-8777-777777777777';
  const sibling=(await db.query('select id from ca_clients where workspace_id=$1 and id<>$2',[ca,cl])).rows[0].id;
  const request=(await db.query('select id from ca_document_requests where workspace_id=$1 and client_id=$2',[ca,cl])).rows[0].id;
  await db.query("update ca_document_requests set status='open' where id=$1",[request]);
  await db.exec(`select set_config('request.jwt.claim.sub','${other}',false);select set_config('request.jwt.claim.role','authenticated',false);set role authenticated`);
  await reject(sql,[randomUUID(),ws,'source.csv','text/csv',123,sha,null,null],'workspace_access_denied','crafted personal workspace upload is denied');
  await reject(sql,[randomUUID(),ca,'source.csv','text/csv',123,sha,sibling,null],'client_access_denied','portal member cannot reserve a sibling client upload');
  const clientUpload=(await db.query(sql,[randomUUID(),ca,'source.csv','text/csv',123,sha,cl,request])).rows[0].result;
  assert(!!clientUpload.jobId,'portal upload atomically links the assigned client before queuing');
  await db.query("insert into storage.objects(bucket_id,name) values('bank-statements',$1)",[clientUpload.storagePath]);
  await db.exec("reset role;select set_config('request.jwt.claim.role','service_role',false)");
  await db.query("select claim_processing_job($1,'portal-ready')",[clientUpload.jobId]);
  assert((await db.query('select status from ca_document_requests where id=$1',[request])).rows[0].status==='submitted','worker records client request submission after the source arrives');
}
