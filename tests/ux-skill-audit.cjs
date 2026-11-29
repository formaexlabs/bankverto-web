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
 public:["app/(public)/page.tsx","app/(public)/features/page.tsx","app/(public)/pricing/page.tsx","app/(public)/personal-finance/page.tsx","app/(public)/accountant-workspace/page.tsx","app/(app)/login/page.tsx","app/(app)/signup/page.tsx","app/(public)/privacy/page.tsx"],
 personal:["app/(app)/dashboard/page.tsx","app/(app)/transactions/page.tsx","app/(app)/analytics/page.tsx","app/(app)/accounts/page.tsx","app/(app)/budgets/BudgetsView.tsx","app/(app)/statements/StatementsView.tsx"],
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
const component=read("app/components/BenefitReveal.tsx");
const css=read("app/components/BenefitReveal.module.css");
assert(component.includes('"use client"')&&component.includes("IntersectionObserver")&&component.includes("observer.disconnect()"),"reveal activates once and releases its observer");
assert(!component.includes("addEventListener(\"scroll\"")&&!component.includes("window.scrollY"),"no unthrottled scroll work");
assert(component.includes('matchMedia("(prefers-reduced-motion: reduce)")'),"animation must honour device preference");
assert(component.includes('<h2 id={id} ref={headingRef} className={styles.heading} aria-label={text}>')&&component.includes('{line.trim()}')&&!component.includes('styles.word'),"one readable heading retains visible text and a complete accessible name");
assert(css.includes('.line{opacity:1;overflow-wrap:anywhere}')&&!css.includes('opacity:.32')&&!component.includes('transitionDelay'),"headings remain fully legible before and during enhancement");
assert(css.includes('animation:benefitSettle var(--duration-state)')&&css.includes('.reveal .heading{animation:none!important'),'heading motion shares state tokens and honors reduced motion');
assert(css.includes('.reveal{min-width:0;width:100%')&&!css.includes('.section{width:min(1200px'),"animated text must live inside its own parent layout, not another floating card");
assert(component.includes('id={id}')&&component.includes('className={styles.heading}'),"section-native reveal must preserve the parent heading anchor");
assert(component.includes('const lines=fragments.length===2')&&css.includes('.line{display:block'),"paired benefit sentences should have intentional line breaks on all widths");
assert(css.includes('prefers-reduced-motion:reduce')&&css.includes('opacity:1!important'),"reduced-motion users receive plain legible text");
assert(css.includes("animation:benefitSettle var(--duration-state) var(--ease-out-quart) both")&&tokens.includes("--ease-out-quart:cubic-bezier(.165,.84,.44,1)")&&!css.includes("600ms"),"one-time heading motion uses canonical easing and no legacy word timing");
const publicPages=["app/components/HomeExperience.tsx","app/(public)/features/page.tsx"];
for(const file of publicPages)assert(read(file).includes("<BenefitReveal"),"existing benefit reveal belongs to its flagship editorial layout "+file);
assert(read("app/components/HomeExperience.tsx").includes('className={styles.workspaceHeading}><span className={styles.sectionIndex}')&&read("app/components/HomeExperience.tsx").includes('BenefitReveal id="workspace-heading"'),"homepage word reveal belongs to the workspace choice, not a separate section");
assert(read("app/(public)/features/page.tsx").includes('id="personal-heading" text="Understand your spending.'),"Features reveal replaces the personal section heading");
const pricingPage=read("app/(public)/pricing/page.tsx");
assert(pricingPage.includes('id="compare-heading"')&&pricingPage.includes('id="pricing-heading"')&&pricingPage.includes('<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>'),"Pricing comparison has one visible page heading and an accessible functional workspace switch");
const journeys=read("app/components/FeatureJourneys.tsx");
assert((journeys.match(/<BenefitReveal/g)||[]).length===3,"Converter, Personal and CA pages need distinct statement copy");
assert(journeys.includes('<section className={styles.converterDetails}')&&journeys.includes('<section className={styles.practiceCapabilities}'),"feature reveals belong to existing sections");
const distinctive=["A useful export starts","Review spending against your budget limits","Keep every client record"];
for(const text of distinctive)assert(journeys.includes(text),"each product should have an original benefit line "+text);
const details=read("app/components/FeatureJourneys.module.css"),features=read("app/(public)/features/FeaturesPage.module.css"),pricing=read("app/(public)/pricing/PricingExperience.module.css");
for(const source of [details,features,pricing])assert(!source.includes("linear-gradient(")&&!source.includes("radial-gradient("),"public redesigns should use solid brand surfaces");
assert(!details.includes("animation:drift 7s ease-in-out infinite")&&!details.includes("animation:spin 48s linear infinite"),"perpetual decorative motion must be removed");
assert(!features.includes("storyFloat 5.8s")&&!pricing.includes("artFloat 7s"),"page illustrations should make one deliberate entrance");
for(const source of [details,features,pricing])assert(source.includes("prefers-reduced-motion:reduce"),"responsive reduced motion remains available");
function luminance(hex){
 const channels=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
}
function contrast(a,b){const [hi,lo]=[luminance(a),luminance(b)].sort((a,b)=>b-a);return(hi+.05)/(lo+.05)}
assert(contrast("#5b5149","#f7f0e8")>=4.5&&details.includes("color:#5b5149"),"personal sample caption must meet AA text contrast");
assert(contrast("#a63e09","#fbf7f0")>=4.5&&pricing.includes("color:#a63e09"),"pricing navigation eyebrow must meet AA contrast on ivory background");
const error=read("app/error.tsx"),missing=read("app/not-found.tsx"),docs=read("app/(app)/ca/documents/page.tsx");
assert(error.includes("Reload this page")&&error.includes('href="/features"'),"error recovery must work for anonymous public visitors");
assert(missing.includes("We couldn't find that page.")&&missing.includes('href="/features"'),"404 state must direct visitors to the correct product destination");
assert(docs.includes("Reload client statements"),"retry labels should identify the action");
assert(read("app/(app)/accounts/[id]/page.tsx").includes("Back to accounts"),"account detail load failures need a concrete recovery action");
const featuresPage=read("app/(public)/features/page.tsx");
assert(featuresPage.includes('href="/upload"')&&featuresPage.includes("Upload a statement")&&featuresPage.includes("Sign-in is required for full conversion"),"statement CTA must identify its upload destination and disclose sign-in");
assert(read("app/(public)/pricing/page.tsx").includes("<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>"),"payment calculations and permissions stay in the original checkout");
console.log("PASS source-level UI audit for "+pages.length+" route files; shared states, focus, microcopy, contrast, checkout and one-time motion");
