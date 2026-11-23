const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

const read=path=>fs.readFileSync(path,'utf8');
const tsx=path=>{
 const source=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(source.parseDiagnostics.length,0,
  path+' TSX parser errors: '+source.parseDiagnostics.map(item=>item.messageText).join('; '));
 return source;
};
const personal='app/settings/SettingsClient.tsx';
const practice='app/ca/settings/CASettingsClient.tsx';
const ledger='app/transactions/TransactionTable.tsx';
const review='app/ca/review/page.tsx';
for(const file of [personal,practice,ledger,review])tsx(file);
const p=read(personal),c=read(practice),t=read(ledger),r=read(review);
const settingsCss=read('app/styles/workspace-clarity.css');
const phoneCss=read('app/styles/mobile-ledger.css');
const imports=read('app/layout.tsx');

for(const [scope,source] of [['Personal',p],['CA',c]]){
 assert(source.includes('className="settings-panel-grid"'),scope+' settings need a local navigation and content grid');
 assert(source.includes('className="settings-section-stack"'),scope+' sections need one readable document region');
 assert(source.includes('aria-label="Settings sections"'),scope+' section links need an accessible label');
 assert(source.includes('href="#billing"')||scope==='CA'&&source.includes('href="#practice"'),scope+' should expose relevant section links');
}
assert(p.includes('<a href="#session">Sessions</a>'));
assert(p.indexOf('href="#support"')<p.indexOf('href="#session"'),
 'Personal jump-link order must match the document order');
assert(p.indexOf('<section id="support"')<p.indexOf('<section id="session"'),
 'Personal reading order remains stable');
assert(p.includes("createClient().auth.updateUser({password})"),'password changes remain authenticated');
assert(p.includes("createClient().auth.signOut({scope})"),'local and global session controls stay working');
assert(p.includes('globalSignOutPending'),'global signout must require confirmation');
assert(c.includes("canManageBilling&&<section id="),'CA billing section stays role-gated');
assert(c.includes('isOwner&&<section id="delete-workspace"'),'destructive CA settings remain owner-only');
assert(c.includes('confirmation!==savedName'),'CA deletion confirmation remains exact');
assert(c.includes('<ConfirmAction'),'workspace deletion confirmation remains an explicit dialog');
assert(c.includes('workspaceCookieValue(document.cookie)'),'workspace deletion clears the matching scoped cookie');
assert(settingsCss.includes('.settings-page .settings-panel-grid{display:grid;grid-template-columns:190px'),'desktop settings use a rail');
assert(settingsCss.includes('.settings-page .settings-jump-nav{position:sticky'),'desktop navigation follows the document');
assert(settingsCss.includes('@media(max-width:850px)')&&settingsCss.includes('overscroll-behavior-inline:contain'),
 'mobile settings links should be reachable without wrapping into a tall card');
assert(settingsCss.includes('.settings-page .settings-jump-nav>a:focus-visible'),'keyboard focus must remain visible');

// Existing desktop columns and financial updates must not be changed by mobile presentation.
assert(imports.indexOf('styles/mobile-ledger.css')>imports.indexOf('styles/system/responsive.css'));
assert(t.includes('className=\'transaction-ledger')||t.includes('className="transaction-ledger')||t.includes('transaction-ledger mobile-card-table'),
 'the transaction table must retain its ledger identity');
assert(t.includes("className='narration-toggle-label'"),'source disclosure must explain what can be expanded');
assert(t.includes('className=\'ledger-narration-disclosure\''),'narration must use native, keyboard-operable details');
assert(t.includes('original-bank-narration desktop-bank-narration'),'desktop bank narration must remain available');
assert(t.includes('update(row.id,{category_id:event.target.value||null})'),'category selection keeps the existing authorized mutation');
assert(t.includes("readOnly||saving!==null||bulkBusy"),'edits must respect readonly and in-flight state');
assert(phoneCss.includes('.transaction-ledger.mobile-card-table .narration-toggle-label'));
assert(phoneCss.includes('-webkit-line-clamp: 1'),'source preview should be compact until disclosure');
assert(phoneCss.includes('.ledger-narration-disclosure[open] .original-bank-narration'),
 'expanded narration must remain readable');

// CA queue uses a distinct mobile grid without changing evidence, permissions or routes.
assert(r.includes('className="identity-ledger mobile-card-table ca-review-table"'));
assert(r.includes('<SourceReview documentId={sourceReview.documentId} workspaceId={workspaceId}'),
 'source evidence panel stays scoped to CA workspace');
assert(r.includes('reviewFieldLabel(field)'),'review reasons stay visible');
assert(r.includes('Inspect evidence')&&r.includes('Open statement'),'review actions stay available');
assert(phoneCss.includes('.has-persistent-nav .ca-review-table tbody tr'));
for(const area of ['date amount','counter counter','reason reason','document document','action action']){
 assert(phoneCss.includes(area),'CA queue should preserve mobile grid area '+area);
}
assert(phoneCss.includes('@media (max-width: 380px)'),'narrow phones must use a one-column CA review layout');
assert(phoneCss.includes('.ca-review-table .review-action-stack .btn'),'CA touch actions must have a deliberate size');
assert.equal((phoneCss.match(/\{/g)||[]).length,(phoneCss.match(/\}/g)||[]).length,'mobile layout braces balance');

console.log('PASS premium workspace section navigation, owner-gated settings, mobile ledger disclosures and CA review source actions');
