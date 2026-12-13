const {styleSection}=require('./stylesheet-contract.cjs');
/* Layout regression contract for screenshot issues:
 * Improve Layout - 2.png: redundant Free / Free plan summary
 * Improve Layout - 1.png: duplicate quantities and ragged purchase controls
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const bill=read('app/(app)/ca/billing/BillingView.tsx');
const checkout=read('app/(public)/pricing/PricingCheckout.tsx');
const css=styleSection('pricing-system.css');
const layout=read('app/layout.tsx');
assert.match(bill,/className="card ca-plan-summary"/,'Dedicated plan summary expected');
assert.match(bill,/className="ca-plan-identity"/);
assert.match(bill,/className="ca-plan-status"/);
assert.doesNotMatch(bill,/"Free plan"/,'Redundant Free plan caption must not return');
assert.match(bill,/usage\.plan_name\|\|"Free"/,'Actual plan name comes from entitlement usage');
assert.match(bill,/usage\.subscription_status/,'Paid plan status must still come from backend');
assert.match(checkout,/className="page-pack-grid"/,'Extra pages need a dedicated responsive grid');
assert.match(checkout,/className="page-pack-card"/);
assert.match(checkout,/className="page-pack-count"/);
assert.match(checkout,/className="page-pack-price"/);
assert.doesNotMatch(checkout,/\{p\.pages\.toLocaleString\('en-IN'\)\} pages ·/,'Do not repeat pack quantity in price');
assert.match(checkout,/priceFor\(currencyCatalog,'packs',p\.code,currency,p\.amount_inr_paise\)/,'Displayed prices must remain catalog-controlled');
assert.match(checkout,/localPrice\?formatMinor\(localPrice\.amount_minor,currency\)/,'Always use the selected currency');
assert.match(checkout,/onClick=\{\(\)=>checkout\(p\.code,true\)\}/,'Keep the established checkout flow');
assert.match(checkout,/disabled=\{!!busy\|\|!canPurchase\|\|!p\.active\|\|!currenciesReady\|\|!localPrice\}/,'Never bypass existing purchase gates');
assert.match(checkout,/family==='ca'&&lockedFamily==='ca'&&packs\.length>0&&paymentReady/,'Keep billing readiness gate');
assert.match(css,/\.page-pack-grid\s*\{[\s\S]*?display:\s*grid/,'Real grid layout expected');
assert.match(css,/\.page-pack-card\s*\{[\s\S]*?display:\s*flex/,'Card actions must align');
assert.match(css,/min-height:\s*44px/,'Tap target must be at least 44px');
assert.ok(css.includes('@container')&&css.includes('1120px'),'responsive pack grid breakpoints must exist');
assert.match(read("app/(app)/layout.tsx"),/app-shell\.css/,'Refinement must load');
console.log('CA plan and processing pack layout contract: PASS');
