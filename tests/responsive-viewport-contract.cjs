const {styleSection}=require('./stylesheet-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
const layout=read('app/layout.tsx');
const modulePaths=[
 'app/components/HomeExperience.module.css',
 'app/components/PublicWorkspacesMenu.module.css',
 'app/(public)/pricing/PricingExperience.module.css',
];
const global=styleSection('device-viewport.css');
const modules=Object.fromEntries(modulePaths.map(path=>[path,read(path)]));
assert(/width:\s*"device-width"[\s\S]*initialScale:\s*1[\s\S]*viewportFit:\s*"cover"/.test(layout),'iOS and Android viewport size and safe-area support must be preserved');
assert(global.includes('@media (max-width: 390px)')||global.includes('@media(max-width:390px)'),'very narrow authenticated layouts must get a dedicated refinement');
assert(global.includes('font-size: 16px'),'inputs must not use tiny font sizes that trigger iOS focus auto-zoom');
assert(read('app/components/ExportDialog.module.css').includes('env(safe-area-inset-bottom)')&&read('app/components/WorkspaceCommand.module.css').includes('env(safe-area-inset-bottom)'),'modal overlays need safe-area room');
assert(global.includes('grid-template-areas:')&&global.includes('"date amount"')&&global.includes('"sel act"'),'narrow transaction cards must preserve date/amount priority and accessible actions');
assert(global.includes('.transaction-ledger.mobile-card-table'));
assert(!read('app/styles/app-shell.css').includes('overflow-x: hidden')&&!read('app/styles/app-shell.css').includes('overflow-x: clip'),'never hide accidental horizontal overflow in app-shell');
const menu=modules['app/components/PublicWorkspacesMenu.module.css'];
assert(menu.includes('.menu:not(.mobile)>.panel{left:50%')&&menu.includes('translateX(-50%)'),'public workspace dropdown must fit inside narrow browser widths');
assert(menu.includes('width:min(232px,calc(100vw - 24px))'),'foldable cover display popup must remain within the viewport');
for(const path of [
 'app/components/HomeExperience.module.css','app/(public)/pricing/PricingExperience.module.css',
])assert(modules[path].includes('@media(max-width:360px)'),'every public header and hero requires a small-cover layout: '+path);
assert(menu.includes('animation:bvMenuReveal var(--duration-overlay)')&&menu.includes('.menu[open]>.panel{animation:none}')&&!menu.includes('filter:blur(2px)'),'menu shares overlay timing and disables nonessential reduced-motion effects');
// Compact pricing and dual-display / narrow viewport rules stay aligned across public CSS modules.
assert(modules['app/(public)/pricing/PricingExperience.module.css'].includes('@media(max-width:680px)')&&styleSection('pricing-system.css').includes('@container(max-width:300px)'),'compact pricing intro and plan cards must reflow on narrow screens');
for(const path of ['app/components/HomeExperience.module.css','app/(public)/pricing/PricingExperience.module.css']){
 assert(modules[path].includes('horizontal-viewport-segments:2'),'supported spanned dual displays should avoid a central hinge: '+path);
 assert(modules[path].includes('viewport-segment-left 1 0')&&modules[path].includes('viewport-segment-right 0 0'),'dual-display hinge gap should be used when exposed by the browser: '+path);
}
for(const [path,src] of Object.entries(modules)){
 assert(src.includes('prefers-reduced-motion:reduce')||path.endsWith('PublicWorkspacesMenu.module.css'),'animation/motion preferences must remain respected: '+path);
 let level=0;
 for(const c of src){if(c==='{')level++;if(c==='}')level--;assert(level>=0,'unbalanced CSS block in '+path)}
 assert.equal(level,0,'CSS blocks must be balanced: '+path);
}
assert(global.includes('.mobile-card-table td[data-label]')||read('app/components/PublicLegalRules.css').includes('.mobile-card-table:not(.identity-ledger) td{grid-template-columns:minmax(0,1fr)'),'ordinary tables must still present one column on small phones');
assert(read('app/(app)/transactions/TransactionTable.tsx').includes('ledger-narration-disclosure'),'original bank narration must stay expandable');
assert(read('app/(app)/ca/invoices/invoices.css').includes('@media(max-width:520px)'),'invoice review retains mobile card and form styles');
console.log('PASS narrow cover screens, safe-area overlays, foldable hinge-aware public layouts, transaction review and responsive route contracts');
