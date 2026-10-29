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
  const policy=JSON.parse(readFileSync(join(root,'supabase/migration-policy.json'),'utf8'));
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
    let catalogSnapshot;
    for (const entry of manifest.supplemental_migrations) {
      let filename=basename(entry.source);
      if(entry.source==='database/local-bootstrap/20990101000000_local_catalog_reconciliation.sql'){
        // Rename only this unlinked temporary supplement, never a canonical or
        // applied migration. New forward SQL must run after baseline repair.
        const version=policy.applied_through;
        const instant=new Date(version.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/,'$1-$2-$3T$4:$5:$6Z'));
        instant.setUTCSeconds(instant.getUTCSeconds()+1);
        const localVersion=instant.toISOString().replace(/[-:T]/g,'').slice(0,14);
        const pending=readdirSync(join(root,'database/supabase/migrations')).filter(name=>!Object.hasOwn(policy.applied_files,name)).sort();
        if(pending.length&&localVersion>=pending[0].slice(0,14))throw Error('No local snapshot ordering slot before pending migrations');
        filename=localVersion+'_local_catalog_reconciliation.sql';catalogSnapshot=filename;
      }
      const target = join(destination, 'supabase/migrations', filename);
      if (readdirSync(join(destination, 'supabase/migrations')).some(name=>name.slice(0,14)===filename.slice(0,14))) {
        throw new Error(`Duplicate local prerequisite: ${entry.source}`);
      }
      copyVerified(entry, target);
    }
    copyVerified(manifest.hosted_rls, join(destination, 'supabase/roles.sql'));
    writeFileSync(join(destination, 'supabase/config.toml'), `project_id = "${projectId}"\n[db]\nmajor_version = 17\n[db.seed]\nenabled = false\n`);
    writeFileSync(join(destination, 'LOCAL_REPLAY_ONLY'), 'Disposable local database. Never link or deploy this workdir.\n');
    return {workdir: destination, projectId, catalogSnapshot, migrations: readdirSync(join(destination, 'supabase/migrations')).length};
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
