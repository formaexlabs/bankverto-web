const {styleSection}=require('./stylesheet-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
const layout=read('app/layout.tsx');
const modulePaths=[
 'app/components/HomeExperience.module.css',
 'app/components/PublicWorkspacesMenu.module.css',
 'app/components/FeatureLanding.module.css',
 'app/components/FeatureJourneys.module.css',
 'app/(public)/features/FeaturesPage.module.css',
 'app/(public)/pricing/PricingExperience.module.css',
];
const global=styleSection('device-viewport.css');
const modules=Object.fromEntries(modulePaths.map(path=>[path,read(path)]));
assert(layout.includes('width:"device-width",initialScale:1,viewportFit:"cover"'),'iOS and Android viewport size and safe-area support must be preserved');
assert(read('app/styles/app-shell.css').indexOf('/* Migrated device-viewport.css */')>read('app/styles/app-shell.css').indexOf('/* Migrated mobile-ledger.css */'),'viewport fixes must load after existing mobile table composition');
assert(global.includes('@media(max-width:390px)'),'very narrow authenticated layouts must get a dedicated refinement');
assert(global.includes('input:not([type="checkbox"]):not([type="radio"]),select,textarea){font-size:16px}'),'iPhone inputs must not use font sizes that trigger focus auto-zoom');
assert(global.includes('@media(max-height:500px) and (orientation:landscape)'),'short landscape windows must have scrollable overlays');
assert(global.includes('env(safe-area-inset-bottom)')&&global.includes('env(safe-area-inset-left)')&&global.includes('env(safe-area-inset-right)'),'notched, rounded and folded displays need safe-area room');
assert(global.includes('grid-template-areas:')&&global.includes('"date amount"')&&global.includes('"sel act"'),'narrow transaction cards must preserve date/amount priority and accessible actions');
assert(global.includes('.transaction-ledger.mobile-card-table .transaction-accounting'),'transaction accounting must remain available when cards stack');
assert(!global.includes('overflow-x:hidden')&&!global.includes('overflow-x:clip'),'never hide accidental horizontal overflow instead of fixing it');
const menu=modules['app/components/PublicWorkspacesMenu.module.css'];
assert(menu.includes('.menu:not(.mobile)>.panel{left:50%')&&menu.includes('translateX(-50%)'),'public workspace dropdown must fit inside narrow browser widths');
assert(menu.includes('width:min(232px,calc(100vw - 24px))'),'foldable cover display popup must remain within the viewport');
for(const path of [
 'app/components/HomeExperience.module.css','app/components/FeatureLanding.module.css',
 'app/(public)/features/FeaturesPage.module.css','app/(public)/pricing/PricingExperience.module.css',
])assert(modules[path].includes('@media(max-width:360px)'),'every public header and hero requires a small-cover layout: '+path);
const features=modules['app/(public)/features/FeaturesPage.module.css'];
const desktopHero=features.indexOf('.hero{display:grid;');
const mobileHero=features.indexOf('.hero{grid-template-columns:1fr;');
assert(desktopHero>=0&&mobileHero>desktopHero,'mobile editorial hero must override the desktop hero, not vice versa');
const desktopHeroType=features.indexOf('font-size:clamp(43px,5.4vw,70px)');
const compactHeroType=features.lastIndexOf('font-size:clamp(32px,9vw,37px)');
assert(desktopHeroType>desktopHero&&compactHeroType>mobileHero&&compactHeroType>desktopHeroType,'desktop headline scale cannot override narrow cover typography');
assert(menu.includes('animation:bvMenuReveal var(--duration-overlay)')&&menu.includes('.menu[open]>.panel{animation:none}')&&!menu.includes('filter:blur(2px)'),'menu shares overlay timing and disables nonessential reduced-motion effects');
assert(features.includes('@media(max-width:520px)')&&
 features.includes('.proofGrid{grid-template-columns:minmax(0,1fr);gap:7px;padding:10px}')&&
 features.includes('.proofPane{min-height:0;padding:14px}')&&
 features.includes('.proofArrow{min-height:27px;transform:rotate(90deg)')&&
 !features.includes('.storyFrame{'),
 'Synthetic statement artwork must reflow into complete, readable proof panels on narrow covers');
// The Personal hero now uses a real, clearly disclosed sample dashboard rather than an orbit illustration.
const journeyCss=modules['app/components/FeatureJourneys.module.css'];
const landingCss=modules['app/components/FeatureLanding.module.css'];
const journey=read('app/components/FeatureJourneys.tsx');
const landing=read('app/components/FeatureLanding.tsx');
assert(journey.includes('<figure className={styles.personalDashboard}>')&&journey.includes('<figcaption className={styles.sampleLine}>Illustrative data'),
 'The mobile dashboard retains its sample-data disclosure');
assert(landing.includes('aria-label="Illustrative personal finance overview"')&&landing.includes('SAMPLE DATA · INR'),
 'The financial preview must not imply real user records');
assert(!/planningOrbit|orbitIncome|orbitBudget|orbitWorth/.test(journey+journeyCss),
 'Do not bring back overlapping decorative orbit labels');
assert(journeyCss.includes('@media(max-width:390px)')&&journeyCss.includes('.personalCanvas{grid-template-columns:minmax(0,1fr);gap:18px}')&&journeyCss.includes('.personalTitle,.personalDashboard{min-width:0;max-width:100%}'),
 'Narrow covers stack the Personal hero with shrinkable title and dashboard tracks');
assert(journeyCss.includes('.personalQuickLinks{grid-template-columns:minmax(0,1fr)}')&&journeyCss.includes('.personalQuickLinks>a,.personalQuickLinks>a:first-child{padding:13px 0;min-height:64px}')&&journeyCss.includes('overflow-wrap:anywhere'),
 'Quick-link labels must wrap with generous touch targets in one column');
assert(landingCss.includes('@media(max-width:360px)')&&landingCss.includes('.personalSurface .metricGrid{grid-template-columns:minmax(0,1fr);gap:7px}')&&landingCss.includes('.personalSurface .previewHeading{align-items:flex-start;flex-wrap:wrap;gap:8px}')&&landingCss.includes('.personalSurface .categoryRow>div:first-child{flex-wrap:wrap;gap:4px 10px}'),
 'Financial sample headings, totals and category labels reflow instead of clipping on narrow covers');
assert(modules['app/(public)/pricing/PricingExperience.module.css'].includes('.intro{padding:19px 0 14px}')&&styleSection('pricing-system.css').includes('@container(max-width:300px)'),'compact pricing intro and plan cards must reflow on 280px screens');
for(const path of ['app/components/HomeExperience.module.css','app/(public)/features/FeaturesPage.module.css','app/components/FeatureJourneys.module.css','app/(public)/pricing/PricingExperience.module.css']){
 assert(modules[path].includes('horizontal-viewport-segments:2'),'supported spanned dual displays should avoid a central hinge: '+path);
 assert(modules[path].includes('viewport-segment-left 1 0')&&modules[path].includes('viewport-segment-right 0 0'),'dual-display hinge gap should be used when exposed by the browser: '+path);
}
for(const [path,src] of Object.entries(modules)){
 assert(src.includes('prefers-reduced-motion:reduce')||path.endsWith('PublicWorkspacesMenu.module.css'),'animation/motion preferences must remain respected: '+path);
 let level=0;
 for(const c of src){if(c==='{')level++;if(c==='}')level--;assert(level>=0,'unbalanced CSS block in '+path)}
 assert.equal(level,0,'CSS blocks must be balanced: '+path);
}
assert(styleSection('system/responsive.css').includes('.mobile-card-table:not(.identity-ledger) td{grid-template-columns:minmax(0,1fr)'),'ordinary tables must still present one column on small phones');
assert(styleSection('mobile-ledger.css').includes('.transaction-ledger.mobile-card-table .ledger-narration-disclosure'),'original bank narration must stay expandable');
assert(read('app/(app)/ca/invoices/invoices.css').includes('@media(max-width:520px)'),'invoice review retains mobile card and form styles');
console.log('PASS narrow cover screens, safe-area overlays, foldable hinge-aware public layouts, transaction review and responsive route contracts');
