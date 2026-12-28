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

// (f) Cron recovery caps to max 1 doc per sweep, honors 429 cooldown & resume_count, and records semantic neurons
assert.match(job, /p_slot:\s*'semantic'/);
assert.match(job, /onUsage:\s*recordSemanticNeurons/);
assert.match(job, /isCronSemanticRecoveryEligible/);
assert.match(job, /for\(let i=0;i<5&&sent<1&&!signal\.aborted;i\+\+\)/);
assert.match(job, /MAX_CRON_AUTO_RESUMES\s*=\s*4/);
assert.match(job, /\.eq\('state','pending'\)/);
assert.match(job, /\.eq\('resume_count',expectedCount\)/);
assert.doesNotMatch(job, /recover_stale_semantic_dispatches',\{p_document_id:null\}/);

const Module = require('node:module');
const ts = require('typescript');
function loadSemanticJob() {
  const file = 'lib/processing/semantic-job.ts';
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const base = mod.require.bind(mod);
  mod.require = (key) => {
    if (key === 'server-only') return {};
    if (key === '@vercel/queue') return { send: async () => undefined };
    if (key === '../supabase/service-admin') return { createServiceAdmin: () => ({}) };
    if (key === './vision-consent') return { hasStatementVisionConsent: async () => false, hasStatementGridConsent: async () => false };
    if (key === '../legal-policy') return { unifiedSemanticScopeConfigured: () => false };
    if (key === './workers-ai.mjs') return { createStatementWorkersAi: () => ({}) };
    if (key === './category-resolver') return { ensureDefaultCategories: async () => [], resolveCategoryId: () => null };
    if (key === '../universal-narration-parser') return { isolateCounterpartyAndLabel: () => ({}) };
    if (key === './config') return { PROCESSING_CONFIG: { semanticPatternsPerBatch: 30 } };
    if (key === './transaction-schema-guard') return { sanitizeTransactionPatch: (p) => p };
    return base(key);
  };
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    file,
  );
  return mod.exports;
}

const { isCronSemanticRecoveryEligible } = loadSemanticJob();
const now = Date.parse('2026-12-28T05:00:00.000Z');
assert.equal(isCronSemanticRecoveryEligible({ document_id: 'a', resume_count: 4 }, now), false, 'cron stops at 4 so 1 manual resume remains');
assert.equal(isCronSemanticRecoveryEligible({ document_id: 'a', resume_count: 3 }, now), true, 'cron allows 4th auto-resume');
assert.equal(
  isCronSemanticRecoveryEligible({ document_id: 'a', resume_count: 0, lease_until: '2026-12-28T05:05:00.000Z' }, now),
  false,
  'skips active lease',
);
assert.equal(
  isCronSemanticRecoveryEligible({ document_id: 'a', resume_count: 0, last_http_status: 429, last_error_code: 'provider_rate_limited', last_interrupted_at: '2026-12-28T04:55:00.000Z' }, now),
  false,
  'enforces 10m cooldown after 429',
);
assert.equal(
  isCronSemanticRecoveryEligible({ document_id: 'a', resume_count: 0, last_http_status: 429, last_error_code: 'provider_rate_limited', last_interrupted_at: '2026-12-28T04:49:00.000Z' }, now),
  true,
  'allows recovery after 10m burst 429 cooldown',
);
assert.equal(
  isCronSemanticRecoveryEligible({ document_id: 'a', resume_count: 0, last_http_status: 429, last_error_detail: 'cf_code:4006/reason:quota_daily', last_interrupted_at: '2026-12-28T04:30:00.000Z' }, now),
  false,
  'enforces 60m cooldown for daily quota exhaustion',
);
assert.equal(
  isCronSemanticRecoveryEligible({ document_id: 'a', resume_count: 0, last_http_status: 429, last_error_detail: 'cf_code:4006/reason:quota_daily', last_interrupted_at: '2026-12-28T03:59:00.000Z' }, now),
  true,
  'allows recovery after 60m daily quota cooldown',
);

console.log('PASS semantic telemetry, resume guard, bulk-review lockout fix, cron cooldown, and UI copy contracts');

// (g) afterLedgerCompleted runs enqueueUnifiedSemantics FIRST with an independent timeout
// and logs semantic_enqueue_failed when enqueueing fails or times out.
const statementJob = fs.readFileSync('lib/processing/statement-job.ts', 'utf8');
const afterStart = statementJob.indexOf('async function afterLedgerCompleted(');
assert(afterStart >= 0, 'missing afterLedgerCompleted');
const afterBody = statementJob.slice(afterStart, afterStart + 2200);
const enqueueIdx = afterBody.indexOf('enqueueUnifiedSemantics(job.document_id)');
const remainingIdx = afterBody.indexOf('if (!Number.isFinite(remainingMs) || remainingMs < 8_000)');
const autoBindIdx = afterBody.indexOf('autoBindDocumentBankAccount(');
assert(enqueueIdx > 0 && remainingIdx > enqueueIdx, 'enqueueUnifiedSemantics must run BEFORE remainingMs < 8_000 guard');
assert(autoBindIdx > enqueueIdx, 'enqueueUnifiedSemantics must run BEFORE autoBindDocumentBankAccount');
assert.match(afterBody, /semantic_enqueue_timeout/);
assert.match(afterBody, /code:\s*'semantic_enqueue_failed'/);
assert.match(afterBody, /skipEnqueue:\s*true/);
console.log('PASS afterLedgerCompleted enqueue-first ordering and failure warning contract');
