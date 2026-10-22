import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import {prepareLocalDatabase} from '../scripts/prepare-local-database.mjs';
import {migrationRoot} from '../scripts/check-migrations.mjs';

test('local rebuild preserves every canonical SQL file and stays unlinked', () => {
  const result = prepareLocalDatabase();
  try {
    const source = join(migrationRoot, 'database/supabase/migrations');
    const target = join(result.workdir, 'supabase/migrations');
    const files = readdirSync(source);
    for (const name of files) assert.deepEqual(readFileSync(join(target, name)), readFileSync(join(source, name)));
    const manifest = JSON.parse(readFileSync(join(migrationRoot, 'database/local-bootstrap/manifest.json')));
    assert.equal(result.migrations, files.length + manifest.supplemental_migrations.length);
    assert.equal(existsSync(join(result.workdir, 'supabase/.temp/project-ref')), false);
    assert.equal(existsSync(join(result.workdir, '.env')), false);
    assert.match(readFileSync(join(result.workdir, 'LOCAL_REPLAY_ONLY'), 'utf8'), /Never link or deploy/);
    const roles = readFileSync(join(result.workdir, 'supabase/roles.sql'));
    assert.equal(createHash('sha256').update(roles).digest('hex'), manifest.hosted_rls.sha256);
  } finally {
    rmSync(result.workdir, {recursive: true, force: true});
  }
});
