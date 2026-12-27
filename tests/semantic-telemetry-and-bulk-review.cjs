const assert = require('node:assert/strict');
const fs = require('node:fs');

const migPath = 'database/supabase/migrations/20261227180000_semantic_error_telemetry_and_bulk_review_fix.sql';
const mig = fs.readFileSync(migPath, 'utf8');

// (a) Telemetry columns, sanitization regexes, and backward-compatible 3-arg wrapper
for (const col of [
  'last_error_code text',
  'last_error_stage text',
  'last_http_status integer',
  'last_model text',
  'last_error_detail text',
  'resume_count integer NOT NULL DEFAULT 0',
  'last_interrupted_at timestamptz',
]) {
  assert(mig.includes(col), `missing telemetry column: ${col}`);
}
assert.match(mig, /CREATE OR REPLACE FUNCTION public\.finish_statement_semantic_dispatch_with_telemetry\(/i);
assert.match(mig, /CREATE OR REPLACE FUNCTION public\.finish_statement_semantic_dispatch\(\s*p_document_id uuid,\s*p_dispatch_id uuid,\s*p_outcome text\s*\)/i);
assert.match(mig, /p_error_code ~ '\^\[A-Za-z0-9_:-\]\{1,64\}\$'/);
assert.match(mig, /p_error_detail ~ '\^\[A-Za-z0-9 _\.:\/=-\]\{1,160\}\$'/);
assert.match(mig, /p_http_status BETWEEN 100 AND 599/);
assert.match(mig, /WHEN next_state = 'done' THEN NULL/);
assert.match(mig, /REVOKE ALL ON FUNCTION public\.finish_statement_semantic_dispatch_with_telemetry\(uuid, uuid, text, text, text, integer, text, text\) FROM PUBLIC, anon, authenticated/i);
assert.match(mig, /GRANT EXECUTE ON FUNCTION public\.finish_statement_semantic_dispatch_with_telemetry\(uuid, uuid, text, text, text, integer, text, text\) TO service_role/i);

// (b) Bulk review does NOT stamp reviewed_at/reviewed_by on uncategorized unreviewed rows
const bulkCases = mig.match(/WHEN t\.category_id IS NULL AND coalesce\(t\.review_status, 'unreviewed'\) = 'unreviewed'/g) || [];
assert.equal(bulkCases.length, 4, 'expected 4 CASE guards (fast+slow path x reviewed_at/reviewed_by)');
assert.match(mig, /g\.category_source IS NULL AND coalesce\(g\.review_status, 'unreviewed'\) = 'unreviewed'/i);

// (c) Resume clears stale open attempts only when lease is null/expired and caps resume_count
assert.match(mig, /IF coalesce\(q\.resume_count, 0\) >= 5 THEN/i);
assert.match(mig, /IF q\.lease_until IS NOT NULL AND q\.lease_until > clock_timestamp\(\) THEN/i);
assert.match(mig, /DELETE FROM public\.statement_semantic_ai_attempts/i);
assert.match(mig, /resume_count = coalesce\(q\.resume_count, 0\) \+ 1/i);

// (d) semantic-job.ts passes telemetry and falls back cleanly to 3-arg RPC on PGRST202
const job = fs.readFileSync('lib/processing/semantic-job.ts', 'utf8');
assert.match(job, /finish_statement_semantic_dispatch_with_telemetry/);
assert.match(job, /PGRST202/);
assert.match(job, /reviewed_at\.is\.null,and\(category_source\.is\.null,review_status\.eq\.unreviewed\)/);

// (e) UI exposes plain-English copy only (no raw SQL or model IDs)
const ui = fs.readFileSync('app/(app)/statements/[id]/SemanticEnrichmentStatus.tsx', 'utf8');
assert.doesNotMatch(ui, /statement_semantic_dispatch|statement_semantic_ai_attempts|llama-3|finish_statement_semantic_dispatch/i);
assert.match(ui, /retriesExhausted/);
assert.match(ui, /temporaryServiceIssue/);

console.log('PASS semantic telemetry, resume guard, bulk-review lockout fix, and UI copy contracts');
