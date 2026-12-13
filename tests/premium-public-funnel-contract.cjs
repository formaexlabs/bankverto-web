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
const prices=read('app/(public)/pricing/PricingCheckout.tsx');
const priceCss=styleSection('pricing-system.css');
for(const file of ['app/(public)/pricing/page.tsx','app/(public)/pricing/PricingCheckout.tsx'])parse(file);
assert.equal(fs.existsSync('app/(public)/features/page.tsx'),false,'retired features index route stays removed');

// Pricing remains governed by existing currency, plan, role, and checkout logic.
assert(prices.includes("const purchasable=currenciesReady&&paymentReady&&canPurchase&&p.active&&Boolean(localPrice)"));
assert(prices.includes("const visible=plans.filter("));
assert(priceCss.includes('.pricing-system .pricing-plan.is-suggested{border-color:#fc5000!important'));
assert(priceCss.includes('.pricing-system .pricing-plan.is-suggested::before{content:none}'),'recommendation should be a restrained outline, not fake elevation');
assert(priceCss.includes('.pricing-system .pricing-period-option:disabled{opacity:1'),'disabled billing intervals remain readable');
assert(read('app/components/WorkspaceUpgrade.tsx').includes('paymentReady={paymentReady}'),'catalog readiness must remain a checkout boundary');

// Authentication presentation is quiet; its actual session and consent mechanics stay unchanged.
const auth=read('app/components/AuthForm.tsx');
const authCss=styleSection('system/public.css','public');
const revampCss=authCss;
parse('app/components/AuthForm.tsx');
assert(auth.includes('safeReturnTo(next)'),'safe post-auth redirect is essential');
assert(auth.includes("'/api/auth/signup'")&&auth.includes("createClient().auth.signInWithPassword"),'the existing identity workflow remains authoritative');
assert(auth.includes('termsVersion:TERMS_VERSION,privacyVersion:PRIVACY_VERSION'),'sign-up legal acceptance must remain versioned');
assert(auth.includes("aria-pressed={visible} aria-controls=\"password\""),'password toggle stays understandable');
assert(auth.includes("remaining>0"),'verification resend cooldown remains enforced in UI');
assert(!revampCss.includes('.auth-card{border:1px solid var(--line);box-shadow:0 20px'),'auth card avoids heavy shadow');

// State-driven controls share one spatial indicator without changing checkout selection logic.
assert(prices.includes('data-annual={annual}')&&prices.includes('data-family={family}'));
assert(priceCss.includes('.pricing-period[data-annual="true"]::before')&&priceCss.includes('.pricing-family-options[data-family="ca"]::before'));
assert(priceCss.includes('.pricing-period::before,.pricing-system[data-pricing-context="public"] .pricing-family-options::before{transition:none}'));
assert(prices.includes('className="pricing-tier-label">Suggested</span>'));
assert(auth.includes('className="auth-confirmation-steps"')&&auth.includes('restoreEmailFocus.current=true')&&auth.includes('emailInput.current?.focus()'));
assert(auth.includes('confirmAdult:adult')&&auth.includes('!accepted||!adult'),'consent and age requirements remain unchanged');

// Keep the footer strictly navigational; the requested redundant conversion banner is removed.
const footer=read('app/components/Footer.tsx');
const footerCss=styleSection('system/public.css','public');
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


console.log('PASS public funnel syntax, protected checkout boundaries, flat auth and quiet footer navigation');
