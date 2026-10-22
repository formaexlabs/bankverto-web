import {cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {basename, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkMigrations, migrationRoot} from './check-migrations.mjs';

// Only create a new, unlinked temporary workdir. Never accept a database URL,
// project ref, credentials, or an existing deployment directory.
export function prepareLocalDatabase(root = migrationRoot) {
  checkMigrations(root);
  const manifest = JSON.parse(readFileSync(join(root, 'database/local-bootstrap/manifest.json'), 'utf8'));
  const destination = mkdtempSync(join(tmpdir(), 'bankverto-local-'));
  const projectId = `bankverto-local-${basename(destination).split('-').at(-1).toLowerCase()}`;
  try {
    cpSync(join(root, 'database/supabase/migrations'), join(destination, 'supabase/migrations'), {recursive: true});
    const copyVerified = (entry, target) => {
      const data = readFileSync(join(root, entry.source));
      const hash = createHash('sha256').update(data).digest('hex');
      if (hash !== entry.sha256) throw new Error(`Local prerequisite integrity failed: ${entry.source}`);
      writeFileSync(target, data);
    };
    for (const entry of manifest.supplemental_migrations) {
      const target = join(destination, 'supabase/migrations', basename(entry.source));
      if (readdirSync(join(destination, 'supabase/migrations')).includes(basename(entry.source))) {
        throw new Error(`Duplicate local prerequisite: ${entry.source}`);
      }
      copyVerified(entry, target);
    }
    copyVerified(manifest.hosted_rls, join(destination, 'supabase/roles.sql'));
    writeFileSync(join(destination, 'supabase/config.toml'), `project_id = "${projectId}"\n[db]\nmajor_version = 17\n[db.seed]\nenabled = false\n`);
    writeFileSync(join(destination, 'LOCAL_REPLAY_ONLY'), 'Disposable local database. Never link or deploy this workdir.\n');
    return {workdir: destination, projectId, migrations: readdirSync(join(destination, 'supabase/migrations')).length};
  } catch (error) {
    rmSync(destination, {recursive: true, force: true});
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 2) {
    console.error('This command accepts no target, credentials or deployment arguments.');
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify(prepareLocalDatabase()));
  }
}
