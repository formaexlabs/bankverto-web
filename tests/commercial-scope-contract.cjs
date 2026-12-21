const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const migration=read('supabase/migrations/20261013090000_gate_ca_ledger_allocations.sql');
assert(migration.includes("public.has_plan_feature(auth.uid(),t.workspace_id,'ledger_mapping')"),
 'CA ledger mapping requires database-verified feature entitlement');
assert(migration.includes("w.workspace_type='ca'"),
 'CA workspace family is mandatory; even Personal Pro cannot map bookkeeping ledgers');
assert(migration.includes('ledger_mapping_plan_required'),
 'denied ledger mapping must have a stable non-PII error code');
const dbTest=read('tests/db/review-planning.mjs');
assert(dbTest.includes('Personal cannot create paid CA ledger mappings through RPC'));
assert(dbTest.includes('CA Free cannot use the paid ledger feature'));
const route=read('app/api/transactions/[id]/accounting/route.ts');
assert(route.includes('ledger_mapping_plan_required')&&route.includes("code:'plan_required'"),
 'crafted requests receive a plan-denied response without internal details');
const accounts=read('app/(app)/accounts/AccountsClient.tsx');
assert(accounts.includes('Client bookkeeping belongs in a CA workspace'));
const pricing=read('app/(public)/pricing/PricingCheckout.tsx');
assert(pricing.includes('Personal plans organise your own financial accounts'));
assert(pricing.includes('Client records are distinct from personal bank accounts'));
assert.match(pricing, /Uploads\s*\/\s*month<\/span><strong>\{p\.upload_limit/);
assert.match(pricing, /Pages\s*\/\s*month<\/span><strong>\{p\.page_limit/);
const tally=read('app/api/export/tally/route.ts');
assert(tally.includes('if(!ctx.ca||!ctx.clientId)'));
assert(tally.includes("p_feature_key:'ledger_mapping'"));
const strategy=read('docs/engineering/legacy-pricing-catalog-v2.md');
assert(strategy.toLowerCase().includes('catalog v2'));
assert(strategy.includes('Paid checkout remains disabled'));
console.log('PASS CA-only ledger mapping, tenant boundaries and active catalog contract');
