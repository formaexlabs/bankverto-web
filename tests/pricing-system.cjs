const {styleSection}=require('./stylesheet-contract.cjs');
/* BankVerto pricing revamp: test product truth and rendered purchase safety.
   All prices and entitlements below are synthetic test fixtures. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
function compile(p,overrides={}){
 const file=path.join(__dirname,'..',p);
 const compiled=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
 const original=mod.require.bind(mod);
 mod.require=name=>overrides[name]||original(name);
 mod._compile(compiled,file);return mod.exports;
}
const currency=compile('lib/currencies.ts',{'./currency-data.json':{default:JSON.parse(read('lib/currency-data.json'))}});
const {billingDestination}=compile('lib/upgrade-routing.ts');
const nextLink={default:({href,children,...props})=>React.createElement('a',{...props,href},children)};
function checkoutForSearch(query=''){
 const checkoutModule=compile('app/(public)/pricing/PricingCheckout.tsx',{
  '@/lib/currencies':currency,
  '@/lib/upgrade-routing':{billingDestination},
  '@/lib/razorpay-checkout':compile('lib/razorpay-checkout.ts'),
  'next/link':nextLink,
  '@/lib/motion':{TACTILE_SPRING:{}},
  'motion/react':{motion:new Proxy({},{get:(_,tag)=>({layoutId,transition,...props})=>React.createElement(tag,props)})},
  'next/navigation':{useRouter:()=>({push(){},replace(){},refresh(){}}),useSearchParams:()=>new URLSearchParams(query)}
 });
 return checkoutModule.default;
}
const base=(code,family,amount,uploads,pages,clients)=>({
 code,name:code.split('_').slice(1).join(' ').replace('_annual',''),family,amount_inr_paise:amount,
 billing_interval:code.endsWith('_annual')?'yearly':'monthly',upload_limit:uploads,page_limit:pages,
 seat_limit:1,client_limit:clients??null,active:true,razorpay_plan_id:amount?'plan_test':null
});
const plans=[
 base('personal_free','personal',0,2,50),
 base('personal_plus','personal',19900,20,350),
 base('personal_pro','personal',34900,40,800),
 base('personal_plus_annual','personal',199000,20,350),
 base('personal_pro_annual','personal',349000,40,800),
 base('ca_free','ca',0,2,40,1),
 base('ca_solo','ca',69900,50,800,20),
 base('ca_practice','ca',179900,200,3000,75),
 base('ca_firm','ca',399900,600,8000,250),
 base('ca_solo_annual','ca',699000,50,800,20)
];
const packs=[{code:'pages100',name:'100 pages',pages:100,amount_inr_paise:9900,active:true}];
function render(props={},query=''){const Checkout=checkoutForSearch(query);return renderToStaticMarkup(React.createElement(Checkout,{plans,packs,paymentReady:true,...props}));}
const publicPersonal=render();
assert.match(publicPersonal,/data-pricing-family="personal"/);
assert.match(publicPersonal,/role="group" aria-label="Workspace type"/);
assert.match(publicPersonal,/role="group" aria-label="Billing interval"/);
assert.equal((publicPersonal.match(/aria-label="Workspace type"/g)||[]).length,1,'Public pricing must show exactly one workspace switch');
assert.equal((publicPersonal.match(/aria-label="Billing interval"/g)||[]).length,1,'Public pricing must show exactly one billing switch');
assert.equal((publicPersonal.match(/<li>/g)||[]).length,9,'Three concise highlights per Personal tier');
assert.doesNotMatch(publicPersonal,/\d\d \/ YOUR OPTIONS|Choose your billing interval|What are you working on\?/,'Public pricing should not stack explanatory steps');
assert.match(publicPersonal,/199\.00/,'Actual catalog amount must render');
assert.match(publicPersonal,/Uploads \/ month/);
assert.match(publicPersonal,/Pages \/ month/);
assert.doesNotMatch(publicPersonal,/CA Workspace plans|Extra processing pages|100 pages/);
assert.match(publicPersonal,/href="\/signup">Start free/);
const publicCa=render({},'family=ca');
assert.match(publicCa,/data-pricing-family="ca"/);
assert.match(publicCa,/Tally XML INR vouchers/,'CA pricing must still show accounting-specific capabilities');
assert.match(publicCa,/Set up a CA workspace/,'Public CA checkout must require a workspace first');
assert.equal((publicCa.match(/<li>/g)||[]).length,12,'Three concise highlights per CA tier');
assert.doesNotMatch(publicCa,/page-pack-grid|Extra processing pages/,'Public view should not show an unusable extra-credit catalog');
assert.match(publicCa,/Extra credits are available with an active paid CA workspace/);
assert.doesNotMatch(publicCa,/>Buy pages</,'Public users cannot buy extra credits without verified paid workspace');
const lockedPersonal=render({lockedFamily:'personal',currentPlanCode:'personal_free',paymentReady:false});
assert.match(lockedPersonal,/Current plan/);
assert.match(lockedPersonal,/href="\/settings\?tab=billing">Open workspace/);
assert.doesNotMatch(lockedPersonal,/role="group" aria-label="Workspace type"/);
assert.match(lockedPersonal,/Free plans are available. Paid checkout is temporarily unavailable/);
assert.doesNotMatch(lockedPersonal,/>Choose plan</);
const lockedCAFree=render({lockedFamily:'ca',lockedWorkspaceId:'practice-1',currentPlanCode:'ca_free'});
assert.match(lockedCAFree,/href="\/ca\/settings\?tab=billing&amp;workspaceId=practice-1">Open workspace/);
assert.match(lockedCAFree,/Paid CA plan required/);
assert.doesNotMatch(lockedCAFree,/>Buy pages</);
const lockedCAPaid=render({lockedFamily:'ca',lockedWorkspaceId:'practice-1',currentPlanCode:'ca_solo'});
assert.match(lockedCAPaid,/Manage plan/);
assert.match(lockedCAPaid,/Included in your current plan/);
assert.doesNotMatch(lockedCAPaid,/Start free/,'Paid practice must not offer a false free-plan activation');
assert.match(lockedCAPaid,/Buy pages/);
assert.match(lockedCAPaid,/disabled=""/,'Credit purchase cannot begin before currency lookup');
const notOwner=render({lockedFamily:'ca',lockedWorkspaceId:'practice-1',currentPlanCode:'ca_solo',canPurchase:false});
assert.doesNotMatch(notOwner,/>Choose plan</,'Only workspace owner may purchase');
const paidPersonal=render({lockedFamily:'personal',currentPlanCode:'personal_plus'});
assert.match(paidPersonal,/Included in your current plan/);
assert.doesNotMatch(paidPersonal,/Start free/,'Paid personal workspace cannot restart Free');
const currentAnnual=render({lockedFamily:'personal',currentPlanCode:'personal_plus_annual'});
assert.match(currentAnnual,/Your tier/);
assert.match(currentAnnual,/Manage plan/);
const src=read('app/(public)/pricing/PricingCheckout.tsx'),page=read('app/(public)/pricing/page.tsx'),workspace=read('app/components/WorkspaceUpgrade.tsx'),css=styleSection('pricing-system.css'),layout=read('app/layout.tsx');
assert.match(page,/id="pricing-heading"/);
assert.match(page,/id="compare-plans"/);
assert.doesNotMatch(page,/href="\/pricing\?family=(?:personal|ca)#compare-plans"/,'Public pricing has one workspace selector, not two');
assert.doesNotMatch(page,/className=\{styles\.paths\}|Explore plans|introFoot/,'Public pricing must not repeat hero pathways or sales preambles');
assert.match(page,/Compare Personal Finance and CA Workspace plans/,'Public introduction must explain both audiences succinctly');
assert.match(page,/createPublicCatalogClient/,'Use live public catalog data');
assert.match(workspace,/currentPlanCode=\{currentCode\}/);
assert.match(src,/paymentReady&&canPurchase&&p\.active&&Boolean\(localPrice\)/,'Do not bypass authoritative purchase eligibility');
assert.match(src,/onClick=\{\(\)=>checkout\(p\.code\)\}/,'Keep provider checkout handler');
assert.match(src,/priceFor\(currencyCatalog,'plans',p\.code,currency,p\.amount_inr_paise/,'Keep catalog-driven currency prices');
assert.match(src,/onClick=\{\(\)=>checkout\(p\.code,true\)\}/,'Keep PAYG checkout handler');
assert.match(src,/setAnnual\(false\)/,'Reset annual selection when switching workspace');
assert.match(css,/grid-template-columns:repeat\(auto-fit/,'Cards must reflow intrinsically');
assert.match(css,/pricing-public-toolbar/,'Compact public selectors must share one toolbar');
assert.match(css,/@container\(max-width:660px\)/,'Responsive workspace widths required');
assert.match(css,/min-height:45px/,'Plan purchase targets must be comfortably tappable');
assert.match(css,/prefers-reduced-motion/);
assert.ok(read('app/styles/app-shell.css').indexOf('/* Migrated pricing-system.css */')>read('app/styles/app-shell.css').indexOf('/* Migrated ca-billing-refinement.css */'),'Shared pricing theme must load last');
console.log('PASS pricing system catalog truth, scopes, eligibility, year/month clarity and responsive design contracts');
module.exports={render};
