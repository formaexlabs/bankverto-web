import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const source = 'a'.repeat(64);
const migration = 'database/supabase/migrations/20261218040000_processing_page_telemetry.sql';
const patch = 'select public.update_processing_job($1,$2,$3::jsonb,$4,$5::jsonb) as ok';
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table workspaces(id uuid primary key,workspace_type text);
    create table documents(id uuid primary key,workspace_id uuid,source_sha256 text,status text,password_required boolean,error_code text,error_message text,extracted_at timestamptz,extraction_engine text,extraction_version text,processing_version text,extraction_pipeline_version text,statement_metadata jsonb);
    create table processing_jobs(id uuid primary key,document_id uuid,workspace_id uuid,status text,worker_id text,lease_until timestamptz,stage text,progress int default 0,completed_at timestamptz,error_code text,error_message text,last_error_detail jsonb,started_at timestamptz,updated_at timestamptz,enrichment_completed_rows int,enrichment_total_rows int,input_secret_ciphertext text,input_secret_nonce text,input_secret_expires_at timestamptz);
    create table processing_chunks(id uuid primary key default gen_random_uuid(),job_id uuid,document_id uuid,workspace_id uuid,status text,attempts int default 0,progress int,page_start int,page_end int,chunk_index int,checkpoint jsonb,completed_at timestamptz,started_at timestamptz,error_code text,error_message text,updated_at timestamptz);
    create table transactions(document_id uuid,workspace_id uuid,payload jsonb);
    create table ca_reconciliation_items(workspace_id uuid,transaction_id uuid,status text,note text);
    create function public.is_valid_iso_date(v text) returns boolean language sql as $$ select v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' $$;
    create function public.assert_financial_document_unlocked(uuid) returns void language plpgsql as $$ begin end $$;
    create function public.finalize_document_processing(doc uuid,wid uuid,pages integer,rows jsonb) returns int language plpgsql as $$
    begin
      insert into public.transactions select doc,wid,v from jsonb_array_elements(rows) v;
      return jsonb_array_length(rows);
    end $$;
    grant select,update on documents,processing_jobs,processing_chunks to service_role;
    grant select,insert on transactions to service_role; grant select on workspaces to service_role; grant select,insert on ca_reconciliation_items to service_role;
  `);
  await db.exec(readFileSync(migration, 'utf8'));

  // Telemetry columns exist.
  const cols = (await db.query("select column_name from information_schema.columns where table_name='processing_jobs'")).rows.map(r => r.column_name);
  for (const c of ['completed_pages', 'total_pages', 'current_page', 'last_checkpoint_at', 'last_worker_heartbeat', 'blocked_reason', 'lease_until']) assert.ok(cols.includes(c), c);

  const [workspace, document, job] = Array.from({length: 3}, () => randomUUID());
  const worker = 'cloudflare-vision:' + randomUUID();
  await db.query("insert into workspaces values($1,'personal')", [workspace]);
  await db.query("insert into documents(id,workspace_id,source_sha256,status) values($1,$2,$3,'processing')", [document, workspace, source]);
  await db.query("insert into processing_jobs(id,document_id,workspace_id,status,worker_id,lease_until,stage,progress) values($1,$2,$3,'processing',$4,now()+interval '10 minutes','extracting',30)", [job, document, workspace, worker]);
  const checkpoint = JSON.stringify({version: 'gemma-page-v1', nonce: 'a'.repeat(16), ciphertext: 'b'.repeat(30)});
  await db.query("insert into processing_chunks(job_id,document_id,workspace_id,status,progress,page_start,page_end,chunk_index) select $1::uuid,$2::uuid,$3::uuid,'queued',0,n,n,n-1 from generate_series(1,4)n", [job, document, workspace]);

  await db.exec('set role service_role');
  // Heartbeat without a chunk: sets telemetry, keeps lease.
  assert.equal((await db.query(patch, [job, worker, JSON.stringify({status: 'processing', stage: 'extracting', progress: 30, total_pages: 4, current_page: 1}), null, null])).rows[0].ok, true);
  let row = (await db.query('select completed_pages,total_pages,current_page,last_worker_heartbeat,last_checkpoint_at from processing_jobs where id=$1', [job])).rows[0];
  assert.equal(row.total_pages, 4); assert.equal(row.current_page, 1); assert.equal(row.completed_pages, 0);
  assert.ok(row.last_worker_heartbeat); assert.equal(row.last_checkpoint_at, null);
  // Sealing two pages recounts completed_pages from real chunks and stamps last_checkpoint_at.
  const ids = (await db.query('select id from processing_chunks where job_id=$1 order by page_start', [job])).rows.map(r => r.id);
  for (const id of ids.slice(0, 2)) {
    assert.equal((await db.query(patch, [job, worker, JSON.stringify({status: 'processing', stage: 'extracting', progress: 40, total_pages: 4, current_page: 2}), id, JSON.stringify({status: 'completed', attempts: 1, progress: 100, checkpoint: JSON.parse(checkpoint)})])).rows[0].ok, true);
  }
  row = (await db.query('select completed_pages,last_checkpoint_at from processing_jobs where id=$1', [job])).rows[0];
  assert.equal(row.completed_pages, 2); assert.ok(row.last_checkpoint_at);
  // A stale worker is refused.
  assert.equal((await db.query(patch, [job, 'cloudflare-vision:' + randomUUID(), JSON.stringify({status: 'processing'}), null, null])).rows[0].ok, false);
  // Expired lease is refused.
  await db.exec('reset role');
  await db.query("update processing_jobs set lease_until=now()-interval '1 second' where id=$1", [job]);
  await db.exec('set role service_role');
  assert.equal((await db.query(patch, [job, worker, JSON.stringify({status: 'processing'}), null, null])).rows[0].ok, false);
  await db.exec('reset role');
  await db.query("update processing_jobs set lease_until=now()+interval '10 minutes' where id=$1", [job]);
  await db.query("update processing_chunks set status='completed',progress=100,checkpoint=$2::jsonb where job_id=$1", [job, checkpoint]);

  console.log('PASS Processing telemetry: columns, heartbeat, checkpoint recount, last_checkpoint_at and lease fencing');
} finally {await db.close();}
