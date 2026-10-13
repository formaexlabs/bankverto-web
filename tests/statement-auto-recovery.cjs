const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

const file = 'lib/statement-auto-recovery.ts';
const mod = new Module(file, module);
mod.filename = file;
mod.paths = module.paths;
mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText, file);

const {canAutoResumeJob, autoRecoveryStorageKey} = mod.exports;
const job = {
  id: 'synthetic-job',
  status: 'failed',
  error_code: 'platform_schema_recovered',
  attempts: 1,
};
assert.equal(canAutoResumeJob(job, true), true);
assert.equal(canAutoResumeJob({ ...job, error_code: 'enrichment_upgrade_available' }, true), true);
for(const patch of [
  { attempts: 5 },
  { attempts: -1 },
  { attempts: 1.5 },
  { status: 'queued' },
  { status: 'processing' },
  { error_code: 'ambiguous_ocr_table' },
  { error_code: 'incomplete_ocr_table' },
  { error_code: 'ocr_balance_mismatch' },
  { error_code: 'ai_daily_quota_exhausted' },
  { error_code: null },
  { id: '' },
]){
  assert.equal(canAutoResumeJob({...job,...patch},true),false,
    'a failed OCR job or invalid attempt must never auto-retry');
}
assert.equal(canAutoResumeJob(job, false), false);
assert.equal(canAutoResumeJob(null, true), false);
assert.notEqual(
  autoRecoveryStorageKey(job),
  autoRecoveryStorageKey({ ...job, error_code: 'enrichment_upgrade_available' }),
);

const component = fs.readFileSync('app/statements/[id]/StatementProcessing.tsx','utf8');
assert.match(component, /requestInFlight\.current/,
  'the action must have a synchronous duplicate-submission guard');
assert.match(component, /localStorage\.setItem\(key, 'started'\)/,
  'automatic recovery must be marked before dispatch');
assert.match(component, /if \(!active\) return;/,
  'terminal failed jobs must not poll indefinitely');
assert.doesNotMatch(component, /oldOCRFailure|Date\.parse\('2026-10-13/,
  'remove obsolete historical OCR auto-retry rules');
console.log('PASS one-time infrastructure recovery, failed OCR retry safety, and no terminal polling');
