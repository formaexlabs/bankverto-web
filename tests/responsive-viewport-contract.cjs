const {styleSection}=require('./stylesheet-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
const layout=read('app/layout.tsx');
const global=styleSection('device-viewport.css');
assert(/width:\s*"device-width"[\s\S]*initialScale:\s*1[\s\S]*viewportFit:\s*"cover"/.test(layout),'iOS and Android viewport size and safe-area support must be preserved');
assert(global.includes('@media (max-width: 390px)')||global.includes('@media(max-width:390px)'),'very narrow authenticated layouts must get a dedicated refinement');
assert(global.includes('font-size: 16px'),'inputs must not use tiny font sizes that trigger iOS focus auto-zoom');
assert(read('app/components/ExportDialog.module.css').includes('env(safe-area-inset-bottom)'),'modal overlays need safe-area room');
assert(global.includes('grid-template-areas:')&&global.includes('"date amount"')&&global.includes('"sel act"'),'narrow transaction cards must preserve date/amount priority and accessible actions');
assert(global.includes('.transaction-ledger.mobile-card-table'));
assert(!read('app/styles/app-shell.css').includes('overflow-x: hidden')&&!read('app/styles/app-shell.css').includes('overflow-x: clip'),'never hide accidental horizontal overflow in app-shell');
assert(global.includes('.mobile-card-table td[data-label]')||read('app/components/PublicLegalRules.css').includes('.mobile-card-table:not(.identity-ledger) td{grid-template-columns:minmax(0,1fr)'),'ordinary tables must still present one column on small phones');
assert(read('app/(app)/transactions/TransactionTable.tsx').includes('ledger-narration-disclosure'),'original bank narration must stay expandable');
for(const retired of [
 'app/components/HomeExperience.module.css',
 'app/components/PublicWorkspacesMenu.module.css',
 'app/(public)/pricing/PricingExperience.module.css',
 'app/components/WorkspaceCommand.module.css',
 'app/(app)/ca/invoices/invoices.css',
])assert.equal(fs.existsSync(retired),false,'retired CSS remains deleted: '+retired);
console.log('PASS viewport, safe-area, mobile transaction cards, and retired CSS deletion contracts');
