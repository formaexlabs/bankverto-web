const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');

const read=p=>fs.readFileSync(p,'utf8');
function pages(dir){
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const location=path.join(dir,entry.name);
    if(entry.isDirectory())return pages(location);
    return (entry.name==='page.tsx'||entry.name.endsWith('View.tsx'))?[location.replace(/\\/g,'/')]:[];
  });
}
const routes=pages('app');
assert(routes.length>=50,'verify every route, not just the homepage');

const obsolete=[
  /\b5\s+uploads\b/i,
  /\b500\s+pages\b/i,
  /NVIDIA\s*NIM|GPT[- ]?OSS|Groq\s*(?:API|LLM)|GLM[- ]?OCR/i,
  /direct\s+QuickBooks|direct\s+Xero|600\+\s+bank\s+formats/i,
  /(?:fully\s+)?(?:ISO\s*27001|SOC\s*2)\s+certified/i,
];
for(const file of [
  ...routes,
  ...['app/components/HomeExperience.tsx','app/components/Footer.tsx',
       'app/components/AppNav.tsx','app/components/WorkspaceUpgrade.tsx'],
]){
  const contents=read(file);
  for(const disallowed of obsolete){
    assert.doesNotMatch(contents,disallowed,
      'retired infrastructure, stale quotas or unverified claims in '+file);
  }
}

const homepage=read('app/(public)/page.tsx');
const home=read('app/components/HomeExperience.tsx');
assert.match(homepage,/from\('billing_plans'\)/,'public limits must be loaded from catalog');
assert.match(homepage,/\.in\('code',\['personal_free','ca_free'\]\)/);
assert(home.includes('freePlanAllowance(personalFree)'));
assert(home.includes('freePlanAllowance(caFree)'));
assert(!home.includes('500 pages')&&!home.includes('5 uploads'));

const file='lib/public-plan-copy.ts';
const mod=new Module(file,module);
mod.filename=file;
mod.paths=module.paths;
mod._compile(ts.transpileModule(read(file),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,file);
const {freePlanFromCatalog,freePlanAllowance}=mod.exports;
const catalog=[
  {code:'personal_free',upload_limit:2,page_limit:50},
  {code:'ca_free',upload_limit:2,page_limit:40},
];
assert.deepEqual(freePlanFromCatalog(catalog,'personal_free'),
  {upload_limit:2,page_limit:50});
assert.deepEqual(freePlanFromCatalog(catalog,'ca_free'),
  {upload_limit:2,page_limit:40});
assert.equal(freePlanAllowance(freePlanFromCatalog(catalog,'personal_free')),
  '2 uploads · 50 pages/month');
assert.equal(freePlanAllowance(freePlanFromCatalog(catalog,'ca_free')),
  '2 uploads · 40 pages/month');
for(const untrusted of [
  [{code:'personal_free',upload_limit:'2',page_limit:50}],
  [{code:'personal_free',upload_limit:-1,page_limit:50}],
  [{code:'personal_free',upload_limit:2,page_limit:null}],
  [{code:'personal_free',upload_limit:NaN,page_limit:50}],
  [{code:'personal_free',upload_limit:2.5,page_limit:50}],
  [],
]){
  assert.equal(freePlanFromCatalog(untrusted,'personal_free'),null,
    'the public site must not invent a quota from malformed catalog data');
}
assert.equal(freePlanAllowance(null),null);

const pricing=read('app/(public)/pricing/PricingCheckout.tsx');
const pricingPage=read('app/(public)/pricing/page.tsx');
const workspacePlans=read('app/components/WorkspaceUpgrade.tsx');
assert(!pricingPage.includes("'ca_enterprise'"),'inactive enterprise must not be marketed');
assert(pricing.includes("p.code!=='ca_enterprise'"));
assert(workspacePlans.includes(".neq('code','ca_enterprise')"));
assert(!pricingPage.includes('CA invoice matching uses manually entered'),
  'technical invoice implementation details belong on invoice page, not pricing');
assert(!pricing.includes('Subscriptions opening after payment setup'),
  'one availability notice is enough');
assert(pricing.includes('!paymentReady')&&pricing.includes('purchasable'),
  'paid checkout availability remains an enforced condition');
assert(pricing.includes('href="/terms#refunds"'),'material refunds remain discoverable');
const invoiceApi=read('app/api/ca/invoices/route.ts');
assert(!invoiceApi.includes('preview limit'),'live invoice workflows must not use prototype wording');
assert(read('app/(app)/ca/invoices/InvoicesView.tsx').includes('Invoice PDFs are not imported or verified'),
  'material accounting limitations must remain next to the relevant action');

const shell=read('app/components/PersistentShell.tsx');
const footer=read('app/components/Footer.tsx');
const cookies=read('app/(public)/privacy/CookiePolicy.tsx');
assert(!shell.includes('CookieConsent'),'do not interrupt for nonoptional cookies');
assert(!footer.includes('bankverto:cookie-preferences'),'remove inert cookie settings action');
assert(read('app/(public)/privacy/page.tsx').includes('<Link href="/privacy#cookies">Cookie Policy</Link>'),'cookie disclosures remain accessible from Privacy');
assert(cookies.includes('Only necessary cookies'));
assert(cookies.includes('Legacy notice preference'),'document historical cookie storage');
assert(cookies.includes('Optional analytics are off until you explicitly allow them') && cookies.includes('<AnalyticsPreferenceButton/>'),'provide a real opt-in and a way to revise optional analytics preferences');
const privacyPage=read('app/(public)/privacy/page.tsx');
const termsPage=read('app/(public)/terms/page.tsx');
const signupForm=read('app/components/AuthForm.tsx');
const signupRoute=read('app/api/auth/signup/route.ts');
assert(privacyPage.includes('<SemanticPrivacyPreference/>')&&privacyPage.includes('Creating an account does not enable or authorize optional enhanced AI'),'account-level optional AI preference remains managed on Privacy and default-off');
assert(privacyPage.includes('does not make statement extraction local-only')&&privacyPage.includes('If you do not want a statement sent for the disclosed processing, do not upload it'),'Privacy distinguishes enhanced AI from the upload-specific AI processing requirement');
assert(!signupForm.includes('semanticOptIn')&&!signupRoute.includes('semantic_enrichment_opt_in'),'signup UI and server never capture optional enhanced AI consent');
assert(!termsPage.includes('reviewed="October 23, 2026"'),'Terms does not claim a review date earlier than its displayed version');

const schedule=read('app/components/ScheduledExportControls.tsx');
assert(!schedule.includes('free-tier cron')&&!schedule.includes('queue delivery'),
  'user guidance must not expose infrastructure mechanics');
const access=read('app/components/AccessPanel.tsx');
assert(access.includes('Compare Personal plans'));
assert(!access.includes('Upgrade to Personal Pro'),
  'do not promise a disabled checkout route');
const policy=read('app/components/PolicyAcceptance.tsx');
assert(!policy.includes('were clarified on 11 October'),
  'remove dated revision commentary without removing legal acceptance');
assert(policy.includes("acceptTerms:checked")&&policy.includes("confirmAdult:checked"),
  'legal and age acknowledgements remain explicit');

console.log('PASS '+routes.length+' page routes scanned, live quota copy, public legal/navigation clarity, and no obsolete plan/provider promises');
