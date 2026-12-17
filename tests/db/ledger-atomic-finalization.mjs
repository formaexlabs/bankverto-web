import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const directory = 'database/supabase/migrations/';
const file = readdirSync(directory).find(name => name.endsWith('_atomic_ledger_and_review_direction.sql'));
assert.ok(file, 'atomic ledger migration exists');
const hardening = readFileSync(directory + '20261213125500_atomic_statement_finalizer_and_row_fingerprint.sql', 'utf8');
const finalizer = hardening.match(/create or replace function public\.finalize_cloudflare_statement_checkpoints\([\s\S]*?\n(\$\w*\$);/i)?.[0];
assert.ok(finalizer, 'finalizer definition found');

const db = new PGlite();
try {
  await db.exec(`
    set check_function_bodies = off;
    create table documents(id int primary key, statement_metadata jsonb);
    insert into documents values(1, '{"review_pending_rows":[
      {"statement_sequence":1,"direction":null,"review_pending_fields":["amount"]},
      {"statement_sequence":2,"direction":"credit","review_pending_fields":["amount"]}]}');
  `);
  await db.exec(finalizer.replace(/public\.(processing_jobs|documents)%rowtype/g, 'record'));
  await db.exec(readFileSync(directory + file, 'utf8'));

  const fn = (await db.query(`select proconfig, prosrc from pg_proc where proname='finalize_cloudflare_statement_checkpoints'`)).rows[0];
  assert.ok(fn.proconfig.includes('statement_timeout=120s'));
  assert.match(fn.prosrc, /coalesce\(item->>'direction', ''\) NOT IN \('debit', 'credit'\) THEN 'direction'/);

  const rows = (await db.query('select statement_metadata->\'review_pending_rows\' as rows from documents')).rows[0].rows;
  assert.deepEqual(rows.map(row => row.review_pending_fields), [['amount', 'direction'], ['amount']]);
  console.log('Atomic ledger migration passed.');
} finally {
  await db.close();
}
