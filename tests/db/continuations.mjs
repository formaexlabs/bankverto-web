import fs from 'node:fs';

export async function run(db, assert) {
  const job = '55555555-5555-4555-8555-555555555555';
  const signature = 'a'.repeat(64);
  async function reject(sql, args, message, description) {
    try { await db.query(sql, args); throw Error('unexpected success'); }
    catch (error) { assert(error.message.includes(message), description); }
  }
  await db.query("update processing_jobs set status='processing',worker_id='current',lease_until=now()+interval '5 minutes',attempts=5,error_code='old_retry',error_message='Old retry warning',input_secret_ciphertext='encrypted',input_secret_nonce='nonce',input_secret_expires_at=now()+interval '1 minute' where id=$1", [job]);
  await db.query("insert into private.processing_dispatch_tokens(job_id,token_value,expires_at) values($1,'dispatch-test',now()+interval '1 minute')", [job]);
  await reject("select prepare_processing_chunks($1,'stale',2)", [job], 'processing_lease_lost', 'stale worker cannot replace the extraction plan');
  await db.query("select prepare_processing_chunks($1,'current',2)", [job]);
  const chunks = (await db.query('select * from processing_chunks where job_id=$1 order by chunk_index', [job])).rows;
  assert(chunks.length === 2 && chunks.every((c, i) => c.page_start === i + 1 && c.page_end === i + 1), 'extraction plan bounds each chunk to one page');
  await db.query("select prepare_processing_chunks($1,'current',2)", [job]);
  assert((await db.query('select id from processing_chunks where job_id=$1 order by chunk_index', [job])).rows[0].id === chunks[0].id, 'resuming preserves existing chunk identities');
  await reject("select yield_processing_job($1,'current')", [job], 'processing_no_checkpoint_progress', 'worker cannot reset failure attempts without durable progress');
  await db.query("update processing_chunks set status='completed',checkpoint='{}' where id=$1", [chunks[0].id]);
  await db.query("select prepare_processing_enrichment($1,'current',$2)", [job, signature]);
  await db.query("select yield_processing_job($1,'current')", [job]);
  const yielded = (await db.query('select *,input_secret_expires_at>now()+interval \'14 minutes\' as password_extended from processing_jobs where id=$1', [job])).rows[0];
  assert(yielded.status === 'queued' && yielded.attempts === 4 && yielded.continuations === 1 && !yielded.worker_id && !yielded.lease_until, 'successful continuation preserves failure budget and releases ownership');
  assert(!yielded.error_code && !yielded.error_message, 'successful continuation clears stale errors');
  assert(yielded.password_extended, 'active durable progress refreshes an unexpired encrypted password');
  assert((await db.query("select expires_at>now()+interval '119 minutes' extended from private.processing_dispatch_tokens where job_id=$1", [job])).rows[0].extended, 'active continuation keeps its queue authorization valid');
  await db.query("update processing_jobs set error_code='old_retry',error_message='Old retry warning' where id=$1", [job]);
  await db.query("update documents set error_code='old_retry',error_message='Old retry warning' where id=(select document_id from processing_jobs where id=$1)", [job]);
  await db.query("select claim_processing_job($1,'next')", [job]);
  const claimed = (await db.query('select error_code,error_message from processing_jobs where id=$1', [job])).rows[0];
  const claimedDoc = (await db.query('select error_code,error_message from documents where id=(select document_id from processing_jobs where id=$1)', [job])).rows[0];
  assert(!claimed.error_code && !claimed.error_message && !claimedDoc.error_code && !claimedDoc.error_message, 'claiming a healthy retry clears stale job and document errors');
  await reject("select save_processing_enrichment($1,'current',$2,0,'cipher','nonce')", [job, signature], 'processing_lease_lost', 'previous delivery cannot save AI results after yielding');
  await reject("select yield_processing_job($1,'next')", [job], 'processing_no_checkpoint_progress', 're-reading a completed chunk is not new progress');
  await db.query("select save_processing_enrichment($1,'next',$2,0,'cipher','nonce')", [job, signature]);
  await db.query("select yield_processing_job($1,'next')", [job]);
  assert((await db.query('select continuation_units from processing_jobs where id=$1', [job])).rows[0].continuation_units === 2, 'encrypted AI batch advances durable progress');
  await db.query("select claim_processing_job($1,'third')", [job]);
  await db.query("select prepare_processing_enrichment($1,'third',$2)", [job, 'b'.repeat(64)]);
  assert((await db.query('select count(*)::int n from processing_enrichment_batches where job_id=$1', [job])).rows[0].n === 0, 'changed enrichment context discards obsolete predictions');
  await reject("select save_processing_enrichment($1,'third',$2,0,'cipher','nonce')", [job, signature], 'enrichment_context_changed', 'mismatched context cannot write a batch');
  await db.query("select prepare_processing_chunks($1,'third',3)", [job]);
  assert((await db.query('select continuation_units from processing_jobs where id=$1', [job])).rows[0].continuation_units === 0, 'changed chunk plan resets obsolete progress under its lease');
  await db.exec('set role authenticated');
  await reject('select * from processing_enrichment_batches', [], 'permission denied', 'client cannot read private AI checkpoints');
  await reject("select yield_processing_job($1,'third')", [job], 'permission denied', 'client cannot manipulate worker failure budget');
  await reject("select prepare_processing_chunks($1,'third',3)", [job], 'permission denied', 'client cannot rebuild extraction checkpoints');
  await db.exec('reset role');
}
