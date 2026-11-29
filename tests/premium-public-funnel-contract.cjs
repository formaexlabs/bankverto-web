const {styleSection}=require('./stylesheet-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

const read=file=>fs.readFileSync(file,'utf8');
function parse(path,kind=ts.ScriptKind.TSX){
 const file=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,kind);
 assert.equal(file.parseDiagnostics.length,0,path+' TSX/TS syntax: '+file.parseDiagnostics.map(d=>d.messageText).join('; '));
 return file;
}
const features=read('app/(public)/features/page.tsx');
const featureCss=read('app/(public)/features/FeaturesPage.module.css');
const guide=read('app/(public)/features/StatementConversionGuide.tsx');
const guideCss=read('app/components/FeatureLanding.module.css');
const prices=read('app/(public)/pricing/PricingCheckout.tsx');
const priceCss=styleSection('pricing-system.css');
for(const file of ['app/(public)/features/page.tsx','app/(public)/features/StatementConversionGuide.tsx','app/(public)/pricing/page.tsx','app/(public)/pricing/PricingCheckout.tsx'])parse(file);
parse('lib/statement-conversion-guides.ts',ts.ScriptKind.TS);

// Format-specific editorial guides use the existing authoritative format registry.
assert(guide.includes('guide.sections.map(([heading,body],index)'),'guide body must retain its real format-specific steps');
assert(guide.includes('statementConversionGuides.filter(item => item.slug !== guide.slug)'),'related guide links should use canonical public routes');
assert(guide.includes('className={styles.guideRelated}')&&guide.includes('aria-label="Related bank statement conversion guides"'));
assert(guide.includes("const accountingExport = guide.slug === 'bank-statement-to-tally-xml'"));
assert(guide.includes("accountingExport ? '/accountant-workspace' : '/upload'"),'Tally export cannot masquerade as generic public OCR');
assert(guide.includes('Sign-in required. Available exports and limits depend on your workspace and plan.'));
assert(guide.includes('href="/privacy#statement-processing"'),'privacy route must remain accessible');
assert(!guide.includes('onDrop=')&&!guide.includes('<input type="file"'),'public guide may not invent upload or bypass auth');
assert(guideCss.includes('.guideLayout{display:grid;grid-template-columns:')&&guideCss.includes('.guideAside{position:sticky'));
assert(guideCss.includes('@media(max-width:920px)')&&guideCss.includes('.guideAside{position:static}'),'mobile action panel should remain in normal flow');
assert(guideCss.includes('.guideStepNumber')&&guideCss.includes('.guideEvidence'),'numbered process and source review panel must be styled');

// Feature hero proves what the product does with disclosed, consistent sample data.
assert(features.includes('SYNTHETIC EXAMPLE · NO FILE PROCESSED'));
assert(features.includes('SALARY CREDIT / REF 0172026 / IMPS'));
assert(features.includes('+ ₹42,000.00'),'the source amount and structured amount must be visible');
assert(features.includes('FROM SOURCE TO RECORD'));
assert(featureCss.includes('.proofGrid{display:grid;grid-template-columns:'));
assert(featureCss.includes('.proofFields>div{display:grid;'));
assert(!features.includes('className={styles.storyFrame}'),'no generic three-card workflow art in the feature hero');
assert(!featureCss.includes('.storyFrame{'),'remove dead decorative styles, not another override layer');

// Personal and CA features are distinct functional rows, not repetitive icon-circle cards.
assert(features.includes('className={styles.featureRow}'),'feature catalogue must use compact rows');
assert(features.includes('className={styles.featureCopy}'));
assert(features.includes('className={styles.guideGrid}')&&features.includes('className={styles.guideCard}'));
assert(!features.includes('className={styles.featureCard}'),'feature templates should not drift back to cloned floating cards');
assert(featureCss.includes('.featuresGrid{display:grid;grid-template-columns:repeat(2,'));
assert(featureCss.includes('.featureRow{display:grid;grid-template-columns:28px'));
assert(featureCss.includes('.guideGrid{display:grid;grid-template-columns:repeat(2,'));
assert(featureCss.includes('.featureRow{display:grid;grid-template-columns:28px 24px minmax(0,1fr);gap:11px;min-width:0;align-items:start;padding:19px 2px 20px 0'),'feature rows should keep deliberate content-led spacing');
assert(features.includes('statementConversionGuides.map(guide=>'),'all SEO guide routes should remain in the feature directory');
assert(features.includes('personalFeatures.map((item,index)=>')&&features.includes('practiceFeatures.map((item,index)=>'),'both workspaces retain their full feature inventory');

// Pricing remains governed by existing currency, plan, role, and checkout logic.
assert(prices.includes("const purchasable=currenciesReady&&paymentReady&&canPurchase&&p.active&&Boolean(localPrice)"));
assert(prices.includes("const visible=plans.filter("));
assert(priceCss.includes('.pricing-system .pricing-plan.is-suggested{border-color:#fc5000!important'));
assert(priceCss.includes('.pricing-system .pricing-plan.is-suggested::before{content:none}'),'recommendation should be a restrained outline, not fake elevation');
assert(priceCss.includes('.pricing-system .pricing-period-option:disabled{opacity:1'),'disabled billing intervals remain readable');
assert(read('app/(public)/pricing/page.tsx').includes('paymentReady={paymentReady}'),'catalog readiness must remain a checkout boundary');

// Authentication presentation is quiet; its actual session and consent mechanics stay unchanged.
const auth=read('app/components/AuthForm.tsx');
const authCss=styleSection('system/public.css');
const revampCss=styleSection('revamp-v2.css');
parse('app/components/AuthForm.tsx');
assert(auth.includes('safeReturnTo(next)'),'safe post-auth redirect is essential');
assert(auth.includes("'/api/auth/signup'")&&auth.includes("createClient().auth.signInWithPassword"),'the existing identity workflow remains authoritative');
assert(auth.includes('termsVersion:TERMS_VERSION,privacyVersion:PRIVACY_VERSION'),'sign-up legal acceptance must remain versioned');
assert(auth.includes("aria-pressed={visible} aria-controls=\"password\""),'password toggle stays understandable');
assert(auth.includes("remaining>0"),'verification resend cooldown remains enforced in UI');
assert(authCss.includes('.auth-ledger-art>div{display:grid;grid-template-columns:30px'),'sign-in supporting information uses flat rows');
assert(revampCss.includes('.auth-shell .auth-card{border:0;box-shadow:none;border-radius:0;background:transparent}'),'account entry should not contain a redundant nested panel');

// State-driven controls share one spatial indicator without changing checkout selection logic.
assert(prices.includes('data-annual={annual}')&&prices.includes('data-family={family}'));
assert(priceCss.includes('.pricing-period[data-annual="true"]::before')&&priceCss.includes('.pricing-family-options[data-family="ca"]::before'));
assert(priceCss.includes('.pricing-period::before,.pricing-system[data-pricing-context="public"] .pricing-family-options::before{transition:none}'));
assert(prices.includes('className="pricing-tier-label">Suggested</span>'));
assert(auth.includes('className="auth-confirmation-steps"')&&auth.includes('restoreEmailFocus.current=true')&&auth.includes('emailInput.current?.focus()'));
assert(auth.includes('confirmAdult:adult')&&auth.includes('!accepted||!adult'),'consent and age requirements remain unchanged');

// Keep the footer strictly navigational; the requested redundant conversion banner is removed.
const footer=read('app/components/Footer.tsx');
const footerCss=styleSection('system/public.css');
parse('app/components/Footer.tsx');
assert(!footer.includes('footer-intro')&&!footer.includes('Your statement is the starting point.'),'remove the redundant shared footer CTA');
assert(!footer.includes('footer-callouts')&&!footer.includes('footer-wordmark'),'remove decorative promotional-card clutter');
assert(!footerCss.includes('.reference-footer .footer-callout{'),'delete superseded footer styles rather than hiding old cards');
assert(!footerCss.includes('.reference-footer .footer-wordmark{'));
assert(!footerCss.includes('footer-intro'),'remove unused banner CSS including responsive overrides');
const homeCss=read('app/components/HomeExperience.module.css');
const home=read('app/components/HomeExperience.tsx');
assert(home.includes('<h2>Before you start.</h2><div className={styles.faq}>'));
assert(homeCss.includes('.questions>h2{font-size:36px;align-self:center;justify-self:center;text-align:center;margin:0}'),'center FAQ heading within its desktop column');
assert(homeCss.includes('.questions{grid-template-columns:1fr;gap:24px}'),'preserve stacked FAQ layout at narrow widths');
assert.equal((home.match(/<details><summary>/g)||[]).length,5,'keep the five FAQ entries intact');
assert(home.includes('href="/upload"')&&home.includes('href="/signup"'),'preserve actual upload and signup actions elsewhere');
assert(footer.includes('href={helpHref}'),'practice support route remains scoped');
assert(footer.includes('["Privacy policy","/privacy"]')&&footer.includes('["Terms & software licence","/terms"]')&&footer.includes('["Refunds & cancellation","/refunds"]'));
assert(footer.includes('<details key={group.title}><summary>'),'accessible mobile footer link groups remain');


// Public product journeys: product evidence takes precedence over decorative illustration.
const journeys=read('app/components/FeatureJourneys.tsx');
const journeyCss=read('app/components/FeatureJourneys.module.css');
parse('app/components/FeatureJourneys.tsx');
assert(journeys.includes('aria-label="Explore Personal Finance tools"'));
assert(journeys.includes('href="/personal-finance/subscription-tracker"')&&journeys.includes('href="/personal-finance/ai-money-assistant"'),'quick links must point to actual public tool pages');
assert(journeys.includes('<figure className={styles.personalDashboard}>')&&journeys.includes('<figcaption className={styles.sampleLine}>'),'sample disclosure belongs beside the product proof');
assert(!/planningOrbit|orbitCenter|orbitIncome|orbitBudget|orbitWorth|converterMotion/.test(journeys+journeyCss),'remove decorative orbit and detached particles rather than hiding them');
assert(journeyCss.includes('.personalQuickLinks{grid-template-columns:minmax(0,1fr)}'),'tool links must stack on mobile');
assert(journeyCss.includes('.converterPreview>div:first-child,.practiceDashboard,.personalDashboard{animation:none}'),'every product proof honors reduced motion');

console.log('PASS premium conversion guides, accessible editorial feature rows, real CTA routing, responsive layout, flat auth, quiet footer and protected checkout presentation');
