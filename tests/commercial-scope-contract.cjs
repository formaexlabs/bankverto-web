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
assert.equal(tally.split("p_feature_key:'tally_compatible_exports'").length-1,2,'Tally export POST and GET check the export entitlement');
const strategy=read('docs/engineering/legacy-pricing-catalog-v2.md');
assert(strategy.toLowerCase().includes('catalog v2'));
assert(strategy.includes('Paid checkout remains disabled'));

// Behaviour: the real has_plan_feature plus the entitlement migration, for a non-admin user.
(async()=>{
 const {PGlite}=await import('@electric-sql/pglite');
 const db=new PGlite();
 const entitlements=read('database/supabase/migrations/20260928185655_durable_usage_and_access.sql');
 const hasPlanFeature=entitlements.slice(entitlements.indexOf('create or replace function public.has_plan_feature'),entitlements.indexOf('create or replace function public.get_monthly_personal_usage'));
 const gate=read('database/supabase/migrations/20261223040421_tally_export_entitlement_and_subscription_write_gate.sql');
 const update=gate.slice(gate.indexOf('UPDATE public.billing_plans'),gate.indexOf('-- 2. Personal subscription writes.'));
 const user='11111111-1111-4111-8111-111111111111';
 await db.exec(`
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select '${user}'::uuid $$;
  create table billing_plans(code text primary key, id uuid default gen_random_uuid(), family text, features jsonb, updated_at timestamptz);
  create table active_plan(code text);
  create function public.is_workspace_member(w uuid) returns boolean language sql as $$ select true $$;
  create function public.is_admin() returns boolean language sql as $$ select false $$;
  create function public.effective_workspace_plan(w uuid) returns uuid language sql as $$ select id from public.billing_plans where code=(select code from public.active_plan) $$;
  insert into billing_plans(code,family,features) values
   ('ca_free','ca','["csv_export"]'),('ca_solo','ca','["tally_exports"]'),('ca_solo_annual','ca','["all_solo"]'),
   ('ca_practice','ca','["all_solo"]'),('ca_practice_annual','ca','["all_solo"]'),('ca_firm','ca','["all_practice"]'),('ca_firm_annual','ca','["all_practice"]');
 `);
 await db.exec(hasPlanFeature);
 await db.exec(update);await db.exec(update);
 const allowed=async(code,key)=>{
  await db.exec(`delete from active_plan; insert into active_plan values('${code}')`);
  return (await db.query('select has_plan_feature($1,$1,$2) ok',[user,key])).rows[0].ok;
 };
 assert.equal(await allowed('ca_free','tally_compatible_exports'),false,'CA Free is denied Tally export');
 for(const code of ['ca_solo','ca_solo_annual','ca_practice','ca_practice_annual','ca_firm','ca_firm_annual']){
  assert.equal(await allowed(code,'tally_compatible_exports'),true,`${code} can export to Tally`);
  assert.equal(await allowed(code,'tally_exports'),true,`${code} keeps the older key`);
 }
 assert.equal((await db.query("select jsonb_array_length(features) n from billing_plans where code='ca_solo'")).rows[0].n,2,'re-running adds no duplicate');
 await db.close();
 console.log('PASS CA-only ledger mapping, Tally export entitlement, tenant boundaries and active catalog contract');
})().catch(error=>{console.error(error);process.exitCode=1});
