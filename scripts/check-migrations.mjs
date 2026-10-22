import {createHash} from 'node:crypto';
import {readdirSync, readFileSync, lstatSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

export const migrationRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

function filesAt(root, directory) {
  const location = join(root, directory);
  if (lstatSync(location).isSymbolicLink()) throw new Error(`${directory}: symlink is not allowed`);
  const files = new Map();
  for (const entry of readdirSync(location, {withFileTypes: true})) {
    if (!entry.isFile() || !entry.name.endsWith('.sql')) {
      throw new Error(`${directory}/${entry.name}: only regular SQL files are allowed`);
    }
    files.set(entry.name, sha256(readFileSync(join(location, entry.name))));
  }
  return files;
}

export function checkMigrations(root = migrationRoot) {
  const policy = JSON.parse(readFileSync(join(root, 'supabase/migration-policy.json'), 'utf8'));
  if (policy.version !== 1 || policy.owner !== 'formaexlabs/bankverto-web' ||
      policy.deployment_workdir !== 'database' || policy.legacy_policy !== 'immutable') {
    throw new Error('Unexpected migration ownership policy');
  }
  const legacy = filesAt(root, 'supabase/migrations');
  if (legacy.size !== Object.keys(policy.legacy_files).length) {
    throw new Error('Legacy migrations are frozen; create new migrations under database/supabase/migrations');
  }
  for (const [name, hash] of Object.entries(policy.legacy_files)) {
    if (legacy.get(name) !== hash) throw new Error(`Historical migration changed or missing: ${name}`);
  }
  const canonical = filesAt(root, 'database/supabase/migrations');
  const versions = new Set();
  for (const name of canonical.keys()) {
    const match = /^(\d{14})_([a-z0-9_]+)\.sql$/.exec(name);
    if (!match) throw new Error(`Invalid canonical migration filename: ${name}`);
    const version = match[1];
    if (versions.has(version)) throw new Error(`Duplicate canonical migration version: ${version}`);
    versions.add(version);
    if (!(name in policy.applied_files) && version <= policy.applied_through) {
      throw new Error(`New migration precedes recovered history: ${name}`);
    }
  }
  for (const [name, hash] of Object.entries(policy.applied_files)) {
    if (canonical.get(name) !== hash) throw new Error(`Applied migration changed or missing: ${name}`);
  }
  return {legacy: legacy.size, canonical: canonical.size, applied: Object.keys(policy.applied_files).length};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const counts = checkMigrations();
    console.log(`Migration integrity passed: ${counts.applied} recovered, ${counts.canonical} canonical, ${counts.legacy} frozen legacy files.`);
  } catch (error) {
    console.error(`Migration integrity failed: ${error.message}`);
    process.exitCode = 1;
  }
}
