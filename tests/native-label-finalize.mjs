import assert from 'node:assert/strict';
import fs from 'node:fs';

const job = fs.readFileSync('lib/processing/statement-job.ts', 'utf8');
const sql = fs.readFileSync('database/supabase/migrations/20261220171000_native_statement_tier1_labels.sql', 'utf8');
const ui = fs.readFileSync('app/(app)/statements/[id]/SemanticEnrichmentStatus.tsx', 'utf8');

// Deterministic labels are applied before completion on both finalize paths.
assert(/tier1ForRows\(finalizedSourceRows/.test(job), 'PDF path labels rows before finalize_cloudflare_statement_checkpoints');
assert(job.indexOf("tier1ForRows(native.rows") < job.indexOf("'finalize_native_statement_with_balances'"), 'native rows are labelled before the plain finalizer is even considered');
assert(/finalize_native_statement_with_labels/.test(job) && /p_row_labels/.test(job), 'native path writes labels through the labelling finalizer');
// Rolling deploy: a missing function must fall back to the plain finalizer, never fail the statement.
assert(/PGRST202/.test(job) && /finalize_native_statement_with_balances',nativeArgs/.test(job), 'missing labels function falls back to the plain finalizer');
// No AI call can run before completion: enrichment is only started from afterLedgerCompleted.
const beforeCompletion = job.slice(job.indexOf('async function tier1ForRows'), job.indexOf('// Optional enrichment.'));
assert(!/extractPage|semantic|enrichUnknownMerchantCategories|fetch\(/.test(beforeCompletion), 'Tier 1 is rules and memory only');
assert(/enrichUnknownMerchantCategories/.test(job.slice(job.indexOf('async function afterLedgerCompleted'))), 'AI category enrichment stays in the post-completion step');

// The SQL wraps the existing finalizer in one transaction, only fills empty fields, and is service-role only.
assert(/public\.finalize_native_statement_with_balances\(p_job_id/.test(sql), 'wraps the existing finalizer');
assert(/coalesce\(t\.merchant_name,/.test(sql) && /t\.category_id is null/.test(sql), 'never overwrites an existing label or category');
assert(/ok\.workspace_id = job\.workspace_id or ok\.workspace_id is null/.test(sql), 'category must belong to the workspace');
assert(/revoke all on function public\.finalize_native_statement_with_labels[\s\S]*from public, anon, authenticated/.test(sql));
assert(/grant execute on function public\.finalize_native_statement_with_labels[\s\S]*to service_role/.test(sql));

// The UI says plainly that AI enrichment is still running and what is already applied.
assert(/AI refining/.test(ui) && /AI is still refining/.test(ui) && /already applied/.test(ui));
console.log('PASS deterministic merchant labels are written before completion; AI enrichment stays async and visible');
