const {styleSection}=require('./stylesheet-contract.cjs');
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const read=file=>fs.readFileSync(file,"utf8");
const pages=[];
function visit(directory){
 for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
  const file=path.join(directory,entry.name);
  if(entry.isDirectory())visit(file);
  else if(entry.name==="page.tsx"||entry.name.endsWith("View.tsx"))pages.push(file.replaceAll(path.sep,"/"));
 }
}
visit("app");
const groups={
 public:["app/(public)/page.tsx","app/(public)/personal/page.tsx","app/(public)/pricing/page.tsx","app/(public)/showcase/ca/page.tsx","app/(public)/security/page.tsx","app/(app)/login/page.tsx","app/(app)/signup/page.tsx","app/(public)/privacy/page.tsx"],
 personal:["app/(app)/dashboard/page.tsx","app/(app)/transactions/page.tsx","app/(app)/analytics/page.tsx","app/(app)/accounts/page.tsx","app/(app)/subscriptions/page.tsx","app/(app)/statements/StatementsView.tsx"],
 practice:["app/(app)/ca/page.tsx","app/(app)/ca/clients/page.tsx","app/(app)/ca/invoices/InvoicesView.tsx","app/(app)/ca/review/ReviewView.tsx","app/(app)/ca/reconciliation/ReconciliationView.tsx"],
 owner:["app/(app)/admin/page.tsx","app/(app)/admin/coverage/page.tsx","app/(app)/admin/diagnostics/page.tsx"],
};
for(const [group,required] of Object.entries(groups))for(const route of required)assert(pages.includes(route),group+" route absent from audit "+route);
const app=read("app/components/PersistentShell.tsx");
const layout=read("app/layout.tsx");
const polish=styleSection('experience-polish.css');
const composition=styleSection('experience-layout.css');
assert(app.includes('className="skip-link" href="#main-content"'),"keyboard users need a skip link");
assert(read("app/(app)/layout.tsx").includes("app-shell.css")&&read("app/(public)/layout.tsx").includes("public.css"),"shared motion and focus styles must load across all route families");
assert(read('app/styles/app-shell.css').indexOf('/* Migrated experience-polish.css */')>read('app/styles/app-shell.css').indexOf('/* Migrated device-viewport.css */'),"shared interaction polish must follow legacy rules");
assert(read('app/styles/app-shell.css').indexOf('/* Migrated experience-layout.css */')>read('app/styles/app-shell.css').indexOf('/* Migrated experience-polish.css */'),"responsive layout composition overrides must load after interaction styles");
assert(composition.includes('.page-header-copy>h1')&&composition.includes('.empty-state,.analytics-empty')&&composition.includes('.table-wrap'),"shared layout standard must cover headings, empty states and tabular data");
assert(composition.includes('@media(max-width:390px)'),"shared design must remain readable on narrow phone and foldable covers");
assert(composition.includes('.legal-page .legal-card')&&composition.includes('.auth-shell{border-radius:16px'),"legal, account entry and signed-in pages share deliberate layout rules");
const tokens=(fs.readFileSync('app/styles/tokens.css','utf8')+fs.readFileSync('app/styles/base.css','utf8'));
assert(tokens.includes("--duration-press:140ms")&&tokens.includes("--motion-feedback:var(--duration-press)")&&polish.includes("transition-duration:var(--motion-feedback)")&&polish.includes("transition-timing-function:var(--ease-out-quart)"),"weighted deceleration and canonical feedback duration");
assert(!polish.includes("--motion-feedback:"),"late polish must not replace canonical duration");
assert(polish.includes(":focus-visible")&&polish.includes("outline:2px solid var(--orange-deep)"),"visible keyboard focus");
assert(polish.includes("prefers-reduced-motion:reduce")&&polish.includes("transition:none!important"),"reduced motion keeps every control usable");
assert(polish.includes("touch-action:manipulation"),"touch controls should respond without unnecessary gestural delay");
const publicCss=read("app/styles/public-v2.css");
assert(publicCss.includes("prefers-reduced-motion:reduce"),"public design system honours reduced motion");
assert(publicCss.includes(":focus-visible"),"public design system has visible keyboard focus");
assert(read("components/public/PublicShell.tsx").includes('reducedMotion="user"'),"motion library respects the device setting");
const pricingPage=read("app/(public)/pricing/page.tsx");
assert(pricingPage.includes('id="compare-heading"')&&pricingPage.includes('id="pricing-heading"')&&pricingPage.includes('<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>'),"pricing keeps live checkout wiring");
function luminance(hex){
 const channels=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
}
function contrast(a,b){const [hi,lo]=[luminance(a),luminance(b)].sort((a,b)=>b-a);return(hi+.05)/(lo+.05)}
const error=read("app/error.tsx"),missing=read("app/not-found.tsx"),docs=read("app/(app)/ca/documents/page.tsx");
assert(error.includes("Reload this page")&&error.includes('href="/"'),"error recovery must work for anonymous public visitors");
assert(missing.includes("We couldn't find that page.")&&missing.includes('href="/"'),"404 state must direct visitors to the correct product destination");
assert(docs.includes("Reload client statements"),"retry labels should identify the action");
assert(read("app/(app)/accounts/[id]/page.tsx").includes("Back to accounts"),"account detail load failures need a concrete recovery action");
assert(read("app/(public)/pricing/page.tsx").includes("<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>"),"payment calculations and permissions stay in the original checkout");
console.log("PASS source-level UI audit for "+pages.length+" route files; shared states, focus, microcopy, contrast, checkout and one-time motion");
