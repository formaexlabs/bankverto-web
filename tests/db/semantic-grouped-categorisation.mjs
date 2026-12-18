import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const directory = 'database/supabase/migrations/';
const file = readdirSync(directory).find(name => name.endsWith('_semantic_grouped_categorisation_and_export_fields.sql'));
assert.ok(file, 'grouped categorisation migration exists');
const sql = readFileSync(directory + file, 'utf8');
// One AI request per counterparty, fan-out inside Postgres, recoverable claims.
assert.match(sql, /DISTINCT ON \(e\.grp\)/);
assert.match(sql, /LIMIT 35/);
assert.match(sql, /function public\.propagate_semantic_group_categories/);
assert.match(sql, /function public\.recover_stale_semantic_dispatches/);
assert.match(sql, /semantic_eligible_rows\(p_document_id\)\) THEN/);
assert.match(sql, /delete from public\.statement_semantic_ai_attempts/);
assert.match(sql, /''running_balance'', t\.running_balance::text/);
assert.match(sql, /''bank_reference'', t\.bank_reference/);
assert.doesNotMatch(sql, /grant execute[^;]*to (anon|authenticated|public)/i);
const job = readFileSync('lib/processing/semantic-job.ts', 'utf8');
assert.match(job, /propagate_semantic_group_categories/);
assert.match(job, /recover_stale_semantic_dispatches/);
console.log('Grouped categorisation contract passed.');
