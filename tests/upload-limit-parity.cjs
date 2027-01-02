const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

const EXPECTED_BYTES = 26_214_400; // 25 MiB

function compile(file) {
  const m = new Module(file, module);
  m.filename = file;
  m.paths = module.paths;
  m._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    file,
  );
  return m.exports;
}

const { MAX_UPLOAD_FILE_BYTES } = compile('lib/upload-allowance.ts');
assert.equal(MAX_UPLOAD_FILE_BYTES, EXPECTED_BYTES, 'lib/upload-allowance.ts must export 26,214,400 bytes');

const checkedFiles = [
  'app/(app)/upload/UploadClient.tsx',
  'app/api/upload/prepare/route.ts',
  'app/api/upload/route.ts',
  'lib/processing/statement-job.ts',
];

for (const file of checkedFiles) {
  const src = fs.readFileSync(file, 'utf8');
  assert.match(src, /import\s*\{[^}]*\bMAX_UPLOAD_FILE_BYTES\b[^}]*\}\s*from\s*['"](?:@\/lib|\.\.)\/upload-allowance['"]/, `${file} must import MAX_UPLOAD_FILE_BYTES`);
  assert.doesNotMatch(src, /50\s*\*\s*1024\s*\*\s*1024/, `${file} must not hardcode 50 MiB`);
  assert.doesNotMatch(src, /52_?428_?800/, `${file} must not hardcode 52,428,800 bytes`);
  assert.doesNotMatch(src, /up to 50\s*MB/i, `${file} must not advertise up to 50 MB`);
}

// Verify SQL/RPC migrations agree on 26,214,400 bytes.
const sqlFiles = [
  'database/supabase/migrations/20261213151234_pipeline_atomicity_quota_lock_and_semantic_protection.sql',
  'database/supabase/migrations/20261001115714_transaction_edit_rpc_and_api_surface_hardening.sql',
  'supabase/migrations/20260927174000_durable_upload_preparation.sql',
  'supabase/migrations/20261001053000_transaction_edit_rpc_and_api_surface_hardening.sql',
];
for (const file of sqlFiles) {
  const sql = fs.readFileSync(file, 'utf8');
  assert.match(sql, /26214400/, `${file} must enforce 26214400 bytes`);
  assert.doesNotMatch(sql, /52428800/, `${file} must not enforce 52428800 bytes`);
}

console.log('PASS upload limit parity: client, prepare route, upload route, statement job, allowance module, and SQL/RPC all agree on 26,214,400 bytes');
