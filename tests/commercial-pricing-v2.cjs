const {styleSection}=require('./stylesheet-contract.cjs');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const read=path=>fs.readFileSync(path,'utf8').replace(/\s+/g,' ');
const sql=read('supabase/migrations/20261013115000_commercial_pricing_v2.sql');
const pricing=read('app/(public)/pricing/PricingCheckout.tsx');
const terms=read('app/(public)/terms/page.tsx');
const accounts=read('app/api/accounts/route.ts');
const exportRoute=read('app/api/export/tally/route.ts');
const css=styleSection('system/public.css');
const catalogue=new Map([...sql.matchAll(/\('(personal|ca)_[a-z_]+',\d+,\d+,\d+,/g)].map(m=>{
 const vals=/\('([^']+)',(\d+),(\d+),(\d+),/.exec(m[0]);
 return [vals[1],{price:Number(vals[2]),uploads:Number(vals[3]),pages:Number(vals[4])}];
}));
const expected={
 personal_free:[0,2,50],personal_plus:[19900,20,350],personal_pro:[34900,40,800],
 ca_free:[0,2,40],ca_solo:[69900,50,800],ca_practice:[179900,200,3000],
 ca_firm:[399900,600,8000]
};
for(const [name, [price,uploads,pages]] of Object.entries(expected)){
 const plan=catalogue.get(name);
 assert(plan, 'missing '+name);
 assert.deepEqual([plan.price,plan.uploads,plan.pages],[price,uploads,pages],name+' has inconsistent price or quota');
 if(price){
  const annual=catalogue.get(name+'_annual');
  assert.equal(annual?.price,price*10,name+' annual must cost exactly 10 months');
  assert.equal(annual?.pages,pages,name+' annual retains monthly page cap');
 }
}
for(const p of ['ca_solo','ca_practice','ca_firm']){
 assert(catalogue.get(p).uploads>0,'CA paid uploads require a hard monthly cap');
}
assert(sql.includes('paid_subscriptions_require_price_migration_and_customer_notice'),'existing paid customers must not be silently repriced');
assert(sql.includes("v_code IN ('personal_plus','personal_plus_annual') THEN 3"),'Plus active account limit is server-enforced');
assert(sql.includes("v_code IN ('personal_pro','personal_pro_annual') THEN 6"),'Pro active account limit is server-enforced');
assert(sql.includes("IF coalesce(p_active,true) AND NOT coalesce(v_was_active,false)"),'archive/reactivate cannot bypass account limits');
const ledgerGate=read('supabase/migrations/20261013090000_gate_ca_ledger_allocations.sql');
assert(ledgerGate.includes('ledger_mapping_plan_required')&&ledgerGate.includes('public.has_plan_feature('),
 'Personal and CA Free cannot submit CA ledger account mappings');
assert(/UPDATE public\.plan_feature_entitlements\s+SET enabled=false/.test(sql),'retired accounting connector features must be disabled without destroying audit history');
assert(!pricing.includes('GPT-OSS'), 'retired AI provider must not appear in plans');
assert(!pricing.includes('QuickBooks')&&!pricing.includes('Xero'),'do not advertise removed connectors');
assert(pricing.includes('Tally XML Payment/Receipt vouchers in INR'),'Tally XML scope must be accurate');
assert(pricing.includes('No Tally ledger-mapping exports on Free'),'CA Free Tally limitation needs to be explicit');
assert(pricing.toLowerCase().includes('professional client processing needs a ca workspace'),'Personal is not a cheap CA replacement');
assert(pricing.includes('paymentReady')&&pricing.includes('purchasable')&&pricing.includes(':null}'),'paid checkout must remain disabled until ready');
assert(pricing.includes('visible.map')&&!pricing.includes('comparePlans'),'buyers should see all eligible plans without a collapse control');
assert(exportRoute.includes("p_feature_key:'tally_compatible_exports'")&&exportRoute.includes("if(!ctx.ca||!ctx.clientId)"),
 'actual Tally route must enforce CA entitlement and client scope');
assert(accounts.includes('multiple_accounts_plan_required'),'personal financial-account limits must be clear in API');
assert(css.includes('.pricing-grid-ca:has(>.plan-card:nth-child(4):last-child)')&&css.includes('grid-column:span 3'),'four available practice cards should be symmetrically laid out');
assert(terms.includes('The price, billing interval, renewal schedule and limits shown at checkout apply to a purchase.'),
 'terms must reference the actual checkout agreement');
console.log('PASS redesigned CA-first prices, monthly quotas, annual discounts, feature paywalls, activation safety and layout');
