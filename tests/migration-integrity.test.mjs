import assert from 'node:assert/strict';
import {cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {checkMigrations, migrationRoot} from '../scripts/check-migrations.mjs';

function fixture(action) {
  const root = mkdtempSync(join(tmpdir(), 'bankverto-migrations-'));
  try {
    cpSync(join(migrationRoot, 'supabase'), join(root, 'supabase'), {recursive: true});
    cpSync(join(migrationRoot, 'database'), join(root, 'database'), {recursive: true});
    action(root);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
}
const canonical = (root, name) => join(root, 'database/supabase/migrations', name);
const baseline = checkMigrations();
const policy = JSON.parse(readFileSync(join(migrationRoot, 'supabase/migration-policy.json'), 'utf8'));
const futureVersion = (BigInt(readdirSync(join(migrationRoot, 'database/supabase/migrations')).map((name) => name.slice(0, 14)).sort().at(-1)) + 1n).toString();
const firstApplied = '20260923163602_initial_bankverto_schema.sql';

test('recovered history and existing legacy migrations pass', () => {
  const counts = checkMigrations();
  assert.ok(counts.applied >= 175);
  assert.equal(counts.applied, Object.keys(policy.applied_files).length);
  assert.equal(counts.legacy, 128);
});

test('new forward migrations belong to the canonical directory', () => fixture((root) => {
  writeFileSync(canonical(root, `${futureVersion}_new_schema_change.sql`), 'select 1;\n');
  assert.equal(checkMigrations(root).canonical, baseline.canonical + 1);
}));

test('new legacy migrations are rejected', () => fixture((root) => {
  writeFileSync(join(root, 'supabase/migrations/20261022180000_wrong_owner.sql'), 'select 1;');
  assert.throws(() => checkMigrations(root), /Legacy migrations are frozen/);
}));

test('edits to historical migration SQL are rejected', () => fixture((root) => {
  const file = join(root, 'supabase/migrations/20261002043000_allow_ai_humanized_merchant_source.sql');
  writeFileSync(file, `${readFileSync(file, 'utf8')}\nselect 1;`);
  assert.throws(() => checkMigrations(root), /Historical migration changed/);
}));

test('applied SQL cannot be edited or removed', () => fixture((root) => {
  const file = canonical(root, firstApplied);
  const original = readFileSync(file);
  writeFileSync(file, 'select 1;');
  assert.throws(() => checkMigrations(root), /Applied migration changed/);
  writeFileSync(file, original);
  unlinkSync(file);
  assert.throws(() => checkMigrations(root), /Applied migration changed or missing/);
}));

test('duplicate forward version IDs are rejected', () => fixture((root) => {
  writeFileSync(canonical(root, `${futureVersion}_one.sql`), 'select 1;');
  writeFileSync(canonical(root, `${futureVersion}_two.sql`), 'select 2;');
  assert.throws(() => checkMigrations(root), /Duplicate canonical migration version/);
}));

test('backdated or malformed new migrations are rejected', () => fixture((root) => {
  const file = canonical(root, '20261001000000_out_of_order.sql');
  writeFileSync(file, 'select 1;');
  assert.throws(() => checkMigrations(root), /precedes recovered history/);
  unlinkSync(file);
  writeFileSync(canonical(root, 'new_migration.sql'), 'select 1;');
  assert.throws(() => checkMigrations(root), /Invalid canonical migration filename/);
}));
