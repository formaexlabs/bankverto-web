import fs from 'node:fs';

export async function run(db, assert) {
  await db.exec(fs.readFileSync('database/supabase/migrations/20261130090000_large_statement_budgeted_yield.sql','utf8'));
  await db.exec(fs.readFileSync('database/supabase/migrations/20261130100000_processing_concurrency_gate.sql','utf8'));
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
  await db.query("update processing_jobs set stalled_yields=5 where id=$1", [job]);
  await reject("select yield_processing_job($1,'current')", [job], 'processing_no_checkpoint_progress', 'worker cannot reset failure attempts forever without durable progress');
  await db.query("update processing_jobs set stalled_yields=0 where id=$1", [job]);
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
  const ttl = (await db.query('select extract(epoch from lease_until-now())::float ttl from processing_jobs where id=$1', [job])).rows[0].ttl;
  assert(ttl > 355 && ttl <= 360, 'claim expires within six minutes rather than eighteen');
  assert((await db.query("select refresh_processing_job_lease($1,'next') ok", [job])).rows[0].ok, 'current worker can renew its bounded lease');
  assert(!(await db.query("select refresh_processing_job_lease($1,'current') ok", [job])).rows[0].ok, 'previous worker cannot renew a new delivery');
  const renewed = (await db.query('select extract(epoch from lease_until-now())::float ttl from processing_jobs where id=$1', [job])).rows[0].ttl;
  assert(renewed > 355 && renewed <= 360, 'refresh uses the same six-minute lease');
  assert((await db.query("select update_processing_job($1,'next',$2) ok", [job,{enrichment_completed_rows:4,enrichment_total_rows:129}])).rows[0].ok, 'current worker publishes validated row counts');
  assert(!(await db.query("select update_processing_job($1,'current',$2) ok", [job,{enrichment_completed_rows:100,enrichment_total_rows:129}])).rows[0].ok, 'previous delivery cannot forge row progress');
  await reject("select update_processing_job($1,'next',$2)", [job,{enrichment_completed_rows:130,enrichment_total_rows:129}], 'processing_enrichment_coverage_bounds', 'row coverage cannot exceed transaction count');
  await db.query("select prepare_processing_enrichment($1,'next',$2)",[job,signature]);
  assert((await db.query('select enrichment_completed_rows from processing_jobs where id=$1',[job])).rows[0].enrichment_completed_rows===4,'unchanged context preserves validated row counts');
  const claimed = (await db.query('select error_code,error_message from processing_jobs where id=$1', [job])).rows[0];
  const claimedDoc = (await db.query('select error_code,error_message from documents where id=(select document_id from processing_jobs where id=$1)', [job])).rows[0];
  assert(!claimed.error_code && !claimed.error_message && !claimedDoc.error_code && !claimedDoc.error_message, 'claiming a healthy retry clears stale job and document errors');
  await reject("select save_processing_enrichment($1,'current',$2,0,'cipher','nonce')", [job, signature], 'processing_lease_lost', 'previous delivery cannot save AI results after yielding');
  await db.query("update processing_jobs set stalled_yields=5 where id=$1", [job]);
  await reject("select yield_processing_job($1,'next')", [job], 'processing_no_checkpoint_progress', 're-reading a completed chunk is not new progress once the stall budget is spent');
  await db.query("update processing_jobs set stalled_yields=0 where id=$1", [job]);
  await db.query("select save_processing_enrichment($1,'next',$2,0,'cipher','nonce')", [job, signature]);
  await db.query("select yield_processing_job($1,'next')", [job]);
  assert((await db.query('select continuation_units from processing_jobs where id=$1', [job])).rows[0].continuation_units === 2, 'encrypted AI batch advances durable progress');
  await db.query("select claim_processing_job($1,'third')", [job]);
  await db.query("select prepare_processing_enrichment($1,'third',$2)", [job, 'b'.repeat(64)]);
  assert((await db.query('select enrichment_completed_rows + enrichment_total_rows n from processing_jobs where id=$1',[job])).rows[0].n===0,'changed context clears obsolete row counts');
  assert((await db.query('select count(*)::int n from processing_enrichment_batches where job_id=$1', [job])).rows[0].n === 0, 'changed enrichment context discards obsolete predictions');
  await reject("select save_processing_enrichment($1,'third',$2,0,'cipher','nonce')", [job, signature], 'enrichment_context_changed', 'mismatched context cannot write a batch');
  await db.query("select prepare_processing_chunks($1,'third',3)", [job]);
  assert((await db.query('select continuation_units from processing_jobs where id=$1', [job])).rows[0].continuation_units === 0, 'changed chunk plan resets obsolete progress under its lease');
  await db.query("update processing_jobs set attempts=1,lease_until=now()-interval '1 second' where id=$1", [job]);
  assert(!(await db.query("select refresh_processing_job_lease($1,'third') ok", [job])).rows[0].ok, 'terminated worker cannot revive an expired lease');
  await db.query("select claim_processing_job($1,'replacement')", [job]);
  assert((await db.query('select worker_id from processing_jobs where id=$1', [job])).rows[0].worker_id === 'replacement', 'queue redelivery reclaims a crashed worker after lease expiry');
  assert(!(await db.query("select update_processing_job($1,'third','{\"progress\":100}') ok", [job])).rows[0].ok, 'crashed worker cannot overwrite replacement progress');
  assert((await db.query('select count(*)::int n from processing_chunks where job_id=$1', [job])).rows[0].n === 3, 'crash recovery preserves the saved extraction plan');
  await db.exec('set role authenticated');
  await reject('update processing_jobs set enrichment_completed_rows=100 where id=$1',[job],'permission denied','client cannot alter validated row progress');
  await reject('select * from processing_enrichment_batches', [], 'permission denied', 'client cannot read private AI checkpoints');
  await reject("select yield_processing_job($1,'third')", [job], 'permission denied', 'client cannot manipulate worker failure budget');
  await reject("select prepare_processing_chunks($1,'third',3)", [job], 'permission denied', 'client cannot rebuild extraction checkpoints');
  await db.exec('reset role');
  // Concurrency gate: standard jobs leave one slot for paid jobs.
  await db.query("update processing_jobs set status='queued',worker_id=null,lease_until=null where id=$1", [job]);
  const other = (await db.query("select id from processing_jobs where id<>$1 limit 1", [job])).rows[0];
  const gate = async (id, priority, max) => (await db.query("select claim_processing_job_gated($1::uuid,'gate-worker',$2::boolean,$3::integer) r", [id, priority, max])).rows[0].r;
  await db.query("update processing_jobs set status='processing',worker_id='holder',lease_until=now()+interval '5 minutes' where id=$1", [job]);
  if (other) {
    await db.query("update processing_jobs set status='queued' where id=$1", [other.id]);
    assert((await gate(other.id, false, 2))?.busy === true, 'standard job waits when only the paid-reserved slot is left');
    await db.query("update processing_jobs set status='queued',worker_id=null,lease_until=null where id=$1", [job]);
  }
}
