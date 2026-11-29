const {styleSection}=require('./stylesheet-contract.cjs');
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
const personal='app/(app)/settings/SettingsClient.tsx';
const practice='app/(app)/ca/settings/CASettingsClient.tsx';
const ledger='app/(app)/transactions/TransactionTable.tsx';
const review='app/(app)/ca/review/ReviewView.tsx';
for(const file of [personal,practice,ledger,review])tsx(file);
const p=read(personal),c=read(practice),t=read(ledger),r=read(review);
const settingsCss=styleSection('workspace-clarity.css');
const phoneCss=styleSection('mobile-ledger.css');
const imports=read('app/layout.tsx');

for(const [scope,source] of [['Personal',p],['CA',c]]){
 assert(source.includes('className="settings-panel-grid"'),scope+' settings need a local navigation and content grid');
 assert(source.includes('className="settings-section-stack"'),scope+' sections need one readable document region');
 assert(source.includes('aria-label="Settings sections"'),scope+' section links need an accessible label');
 assert(source.includes('href="#billing"')||scope==='CA'&&source.includes('href="#practice"'),scope+' should expose relevant section links');
}
assert(p.includes('<a href="#session">Sign-in and sessions</a>'));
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

// Navigation presents the authorized route families without duplicating report destinations.
const appNav=read('app/components/AppNav.tsx'),contextBar=read('app/components/WorkspaceContextBar.tsx'),shellCss=styleSection('system/shell.css');
tsx('app/components/AppNav.tsx');tsx('app/components/WorkspaceContextBar.tsx');
assert(appNav.includes('"Books & matching"')&&appNav.includes('"Tally & rules"'));
assert(appNav.includes('["Financial reports","/analytics?tab=reports"]')&&appNav.includes('["Planning","/plan"]'));
assert(appNav.includes('accessResolved&&!clientAccess?practiceMore.map'));
assert(appNav.includes('caNavigationMembership<')&&appNav.includes('encodeURIComponent(workspace)'));
assert(appNav.includes('mobileTrigger?.focus({preventScroll:true})')&&appNav.includes('!items.includes(document.activeElement as HTMLElement)'));
assert(appNav.includes('pathname===href?"page":active(href)?"location":undefined'));
assert(contextBar.includes('parent&&<><Link href={href(parent)}>')&&contextBar.includes("params.set('workspaceId',workspaceId)")&&contextBar.includes("params.set('clientId',clientId)")&&contextBar.includes("if(!parent)return null"));
assert(shellCss.includes('.workspace-navigation.workbench-navigation .app-nav-section>a.active')&&shellCss.includes('box-shadow:inset 2px 0 var(--orange-deep)'));
assert(appNav.indexOf('className="app-nav-link workspace-change"')<appNav.indexOf('className="app-nav-main"'),'workspace switch precedes tool navigation');

// Shared workspace search and wide-table navigation remain keyboard-accessible.
const command=read('app/components/WorkspaceCommand.tsx');
const commandCss=read('app/components/WorkspaceCommand.module.css');
const tableFrame=read('app/components/TableFrame.tsx');
const componentCss=styleSection('system/components.css');
tsx('app/components/WorkspaceCommand.tsx');tsx('app/components/TableFrame.tsx');
assert(command.includes("words.every(word=>item.label.toLowerCase().includes(word))"),'search only authorized destination labels');
assert(command.includes("event.key==='Enter'&&searching&&links.length")&&command.includes('links[0]?.click()'),'Enter from the search field opens the first result');
assert(command.includes('event.nativeEvent.isComposing')&&command.includes('aria-haspopup="dialog"'),'search respects IME and exposes modal semantics');
assert(commandCss.includes('.resultHeading')&&commandCss.includes('.dialog[open]{animation:none}'));
assert(tableFrame.includes('new MutationObserver(observeTable)')&&tableFrame.includes('observer.unobserve(observed)'),'replaced tables must remain measured');
assert(tableFrame.includes('aria-label="Scroll columns left"')&&tableFrame.includes('aria-label="Scroll columns right"'),'both horizontal actions must be labeled');
assert(tableFrame.includes('aria-disabled={atStart}')&&tableFrame.includes('aria-disabled={atEnd}')&&tableFrame.includes('prefers-reduced-motion: reduce'));
assert(componentCss.includes('.table-scroll-actions button:focus-visible'));

// Shared document workflow distinguishes source loading from failure and shows only actual progress.
const uploadClient=read('app/(app)/upload/UploadClient.tsx');
const workflowCss=styleSection('system/workflows.css');
const sourceReview=read('app/components/SourceReview.tsx');
const sourceReviewCss=styleSection('review-planning.css');
const processingStatus=read('app/components/ProcessingStatus.tsx');
for(const file of ['app/(app)/upload/UploadClient.tsx','app/components/SourceReview.tsx','app/components/ProcessingStatus.tsx'])tsx(file);
assert(uploadClient.includes('data-dragging={draggingFiles&&!busy&&!!allowance}')&&uploadClient.includes('choose(e.dataTransfer.files)'));
assert(workflowCss.includes('.upload-drop[data-dragging=true]'));
assert(sourceReview.includes('Opening source evidence…')&&sourceReview.includes('className="source-load-error"')&&sourceReview.includes('Original bank narration'));
assert(sourceReview.includes('returnFocus.current?.isConnected')&&sourceReview.includes('heading.current?.focus()'));
assert(sourceReview.includes('encodeURIComponent(workspaceId)')&&sourceReview.includes('referrerPolicy="no-referrer"'));
assert(sourceReviewCss.includes('.source-narration-section'));
assert(processingStatus.includes("aria-current={activeStep?'step':undefined}")&&processingStatus.includes("aria-valuenow={determinate?Math.round(percent):undefined}"));
assert(processingStatus.includes("const done=current==='completed'||itemIndex<index"));

// Existing desktop columns and financial updates must not be changed by mobile presentation.
assert(read('app/styles/app-shell.css').indexOf('/* Migrated mobile-ledger.css */')>read('app/styles/app-shell.css').indexOf('/* Migrated system/responsive.css */'));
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


// Overview metrics must describe the complete authorized workspace, not a latest-file sample.
const personalHome=read('app/(app)/dashboard/page.tsx');
const caHome=read('app/(app)/ca/page.tsx');
const overviewCss=styleSection('revamp-v2.css');
tsx('app/(app)/dashboard/page.tsx');
tsx('app/(app)/ca/page.tsx');
assert(personalHome.includes(".eq('workspace_id',personalId).in('status',['uploaded','queued','processing'])"),
 'Personal pipeline count must be workspace-scoped and include uploaded/queued/processing');
assert(personalHome.includes(".eq('workspace_id',personalId).in('status',['failed','awaiting_input','partial'])"),
 'Personal statement issues cannot count only recent files');
assert(personalHome.includes("const processingIssues=issueError?null:(issueCount??0)"),
 'Failed counts must display unavailable rather than zero');
assert(personalHome.includes("const attention=reviewError||issueError?null:(issueCount??0)+(reviewCount??0)"),
 'Attention counts must remain null when either source fails');
assert(!personalHome.includes("recent.filter(doc=>['failed'"),'recent statement list may not become a global issue count');
assert(!personalHome.includes("const activeJobs=(jobs||[]).filter"),'recent processing jobs may not become workspace totals');
assert(personalHome.includes("plan&&!usageError&&!planError?"),'unknown billing status must not look like an unlimited plan');
assert(personalHome.includes('Review statement issues')&&personalHome.includes('Review transactions'),
 'both kinds of review need clear destinations');
assert(personalHome.includes("className='overview-metric-action'"),'finance metrics must have a navigable action');
assert(caHome.includes("href={hrefFor('/ca/clients',workspaceId)}"),
 'client totals must retain CA workspace scope');
assert(caHome.includes("href={scope('/ca/books')+'&tab=review'}"),
 'practice review totals must retain CA workspace scope');
assert(caHome.includes('In pipeline'),'uploaded statements must not be mislabeled as active processing');
assert(caHome.includes('summaryError')&&caHome.includes("=>result.error?"),
 'CA count query errors must not masquerade as zero');
const workbenchCss=read('app/components/WorkspaceOverview.module.css');
assert(personalHome.includes('styles.summary')&&personalHome.includes('styles.taskRail')&&personalHome.includes('styles.records')&&!personalHome.includes('overview-ingest'),'Personal overview replaces promotional block with real activity, tasks and records');
assert(caHome.includes('styles.summary')&&caHome.includes('styles.taskRail')&&caHome.includes('styles.records')&&caHome.includes('scope("/ca/books")+"&tab=reconciliation"'),'CA overview exposes scoped practice workflows');
assert(workbenchCss.includes('.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))')&&workbenchCss.includes('grid-template-areas:"records tasks"')&&workbenchCss.includes('@media(max-width:359px)'),'new workbench must retain compact desktop and narrow responsive layout');
assert(workbenchCss.includes('@media(prefers-reduced-motion:reduce)')&&workbenchCss.includes('.metrics a:focus-visible'),'workbench motion and focus remain accessible');
assert(overviewCss.includes('@media(max-width:1180px)')&&overviewCss.includes('@media(max-width:660px)'),
 'workspace overview metrics must adapt on tablet and phone');
assert.equal((overviewCss.match(/\{/g)||[]).length,(overviewCss.match(/\}/g)||[]).length,
 'shared financial-overview CSS braces must be balanced');


// Exact cash-flow tables remain accessible, with smaller visual surface density.
const analytics=read('app/(app)/analytics/AnalyticsView.tsx');
const reports=read('app/(app)/ca/reports/ReportsView.tsx');
tsx('app/(app)/analytics/AnalyticsView.tsx');
tsx('app/(app)/ca/reports/ReportsView.tsx');
assert(analytics.includes("className='analytics-data-details'><summary>View exact monthly values</summary>"),
 'Cash-flow table must remain discoverable through a native disclosure');
assert(analytics.includes('<TableFrame label="Chart data"')&&analytics.includes('<caption>Monthly chart values'),
 'Chart bars need an exact text data table');
assert(analytics.includes("aria-label={`${month.label}: money in"),
 'Monthly bars must have readable textual values');
assert(analytics.includes("className='cashflow-chart' role='region'")&&analytics.includes("aria-label='Monthly money-in and money-out chart'")&&analytics.includes('tabIndex={0}'),
 'The monthly chart should provide one labeled keyboard-scroll region');
assert(analytics.includes("className='cashflow-bars' role='img' aria-label=")&&!analytics.includes("className='cashflow-bars' role='img' tabIndex={0}"),
 'Static monthly bars expose text without adding decorative tab stops');
assert(analytics.includes("accountId?supabase.rpc('personal_analytics_for_account'"),
 'Per-account analytics must stay scoped on the server');
assert(analytics.includes("p_workspace_id:workspaceId,p_feature_key:'advanced_reports'"),
 'Advanced reporting must remain plan-gated');
assert(reports.includes("className=\"page ca-page ca-reports-page\""),
 'Report styles must not bleed into other CA pages');
assert(reports.includes("const count=(index:number,value:number|null)=>results[index].error||value===null||!Number.isSafeInteger(value)||value<0?'—'"),
 'A failed report query must display an unavailable value, not a fake zero');
assert(reports.includes('ExportControls workspaceId={workspaceId}'),
 'Report exports must retain the selected CA workspace');
assert(reports.includes('if(!membership||![\"owner\",\"admin\"].includes(membership.role))'),
 'Practice reporting must remain manager-only');
assert(overviewCss.includes('.has-persistent-nav .analytics-page .analytics-bento{display:grid;'),
 'Analytics summaries should remain a compact financial table');
assert(overviewCss.includes('.has-persistent-nav .ca-reports-page .summary-strip{display:grid;'),
 'CA report summary should use the same compact visual contract');
assert(overviewCss.includes('.analytics-data-details>summary:focus-visible'),
 'Data-table disclosure must have a visible keyboard focus state');


// Personal and CA records: filters are presentation-only, totals remain authoritative.
const accountsPage=read('app/(app)/accounts/page.tsx'),budgetsPage=read('app/(app)/budgets/BudgetsView.tsx'),subscriptionsPage=read('app/(app)/subscriptions/SubscriptionsView.tsx'),invoicePage=read('app/(app)/ca/invoices/InvoicesView.tsx'),reconciliationPage=read('app/(app)/ca/reconciliation/ReconciliationView.tsx');
for(const path of ['app/(app)/accounts/page.tsx','app/(app)/budgets/BudgetsView.tsx','app/(app)/subscriptions/SubscriptionsView.tsx','app/(app)/ca/invoices/InvoicesView.tsx','app/(app)/ca/reconciliation/ReconciliationView.tsx'])tsx(path);
assert(accountsPage.includes("accountFilter==='all'||account.active===(accountFilter==='active')"));
assert(accountsPage.includes('saving||loading||!accountsReady||!capacityReady||atCapacity'));
assert(budgetsPage.includes('<meter min={0} max={100}')&&budgetsPage.includes("utilization===null"));
assert(budgetsPage.includes('sumDecimals(total.limits)'),'currency-separated exact totals remain');
assert(subscriptionsPage.includes('id="subscription-calendar"')&&subscriptionsPage.includes('id="recurring-activity"'));
const deskCss=read('app/components/WorkspaceDesk.module.css');
const moneyDesk=read('app/(app)/assistant/page.tsx');
assert(moneyDesk.includes('styles.composer')&&moneyDesk.includes('styles.answerPane')&&moneyDesk.includes('setSubmittedQuestion(value)')&&moneyDesk.includes('No verified answer was returned'));
assert(subscriptionsPage.includes('styles.recurringSummary')&&subscriptionsPage.includes('styles.recurringDesk'));
assert(read('app/(app)/ca/clients/page.tsx').includes('styles.clientDesk')&&read('app/(app)/ca/clients/page.tsx').includes('data-manage={canManageClients}'));
assert(r.includes('setQueueReady(false)')&&r.includes('Review queue unavailable')&&r.includes('selected!==data.workspace.workspace_id')&&r.includes('visible.map(x=>')&&r.includes('balanceDeltas(items)'));
assert(deskCss.includes('@media(max-width:660px)')&&deskCss.includes('@media(prefers-reduced-motion:reduce)'));
assert(p.includes('styles.settingsDesk')&&c.includes('styles.settingsDesk'));
assert(read('app/(app)/billing/BillingView.tsx').includes('Payment records unavailable')&&read('app/(app)/billing/BillingView.tsx').includes('Subscription records unavailable'));
assert(read('app/(app)/ca/billing/BillingView.tsx').includes('styles.billingSummary')&&read('app/(app)/ca/billing/BillingView.tsx').includes('data?.workspace?.is_owner===true'));
assert(read('app/components/WorkspaceUpgrade.tsx').includes('styles.planContext')&&read('app/components/WorkspaceUpgrade.tsx').includes('canPurchase={canPurchase}'));
assert(invoicePage.includes('visibleInvoices.find(x=>x.id===selectedId)')&&invoicePage.includes('invoiceSearch.trim().toLowerCase()'));
assert(invoicePage.includes("'/api/ca/invoices/match'+suffix")&&invoicePage.includes('if(!current||busy||!ready)return'));
assert(invoicePage.includes('styles.invoiceFilterPanel')&&invoicePage.includes('styles.invoiceDesk')&&invoicePage.includes('Matching evidence'));
assert(deskCss.includes('grid-template-areas:"library editor"')&&deskCss.includes('.desk .invoiceDesk'));
assert(read('app/(app)/ca/ledger/LedgerView.tsx').includes('styles.libraryDesk')&&read('app/(app)/ca/rules/RulesView.tsx').includes('styles.libraryDesk'));
assert(read('app/(app)/ca/ledger/LedgerView.tsx').includes('function edit(mapping:Mapping){if(editor.current)editor.current.open=true;'));
assert(reconciliationPage.includes('aria-pressed={selected?.id===item.id}')&&reconciliationPage.includes('Amount unavailable'));
assert(workflowCss.includes('.budget-usage meter')&&workflowCss.includes('.record-filterbar'));

// Report scopes and accounting-library filters preserve source boundaries.
const personalReports=read('app/(app)/reports/ReportsView.tsx'),mappingPage=read('app/(app)/ca/ledger/LedgerView.tsx'),rulesPage=read('app/(app)/ca/rules/RulesView.tsx');
for(const path of ['app/(app)/reports/ReportsView.tsx','app/(app)/ca/ledger/LedgerView.tsx','app/(app)/ca/rules/RulesView.tsx'])tsx(path);
assert(analytics.includes("id='cash-flow-summary'")&&analytics.includes("id='monthly-movement'")&&analytics.includes("id='spending-breakdown'"));
assert(personalReports.includes('Export controls have their own date range.')&&personalReports.includes('id="report-source-quality"'));
assert(reports.includes('value===null||!Number.isSafeInteger(value)||value<0')&&reports.includes('encodeURIComponent(workspaceId)'));
assert(mappingPage.includes('const unmapped=cats.filter(item=>!mappedIds.has(item.id))')&&mappingPage.includes('onClick={()=>startMapping(item.id)}'));
assert(mappingPage.includes('not a check of any particular export')&&mappingPage.includes("if(busy||!ready)return"));
assert(rulesPage.includes("ruleFilter==='all'||item.enabled===(ruleFilter==='enabled')")&&rulesPage.includes('visibleRules.map(rule=>'));
assert(rulesPage.includes("action:'preview'")&&rulesPage.includes('ruleApi+suffix'));
assert(workflowCss.includes('.report-scope-line')&&workflowCss.includes('.mapping-coverage'));

// Support, settings and policy navigation preserve authorized actions and honest data states.
const supportClient=read('app/(app)/support/SupportClient.tsx'),supportInbox=read('app/(app)/admin/SupportInbox.tsx'),adminPage=read('app/(app)/admin/page.tsx'),legalLayout=read('app/components/LegalLayout.tsx');
for(const path of ['app/(app)/support/SupportClient.tsx','app/(app)/admin/SupportInbox.tsx','app/(app)/admin/page.tsx','app/components/LegalLayout.tsx'])tsx(path);
assert(supportClient.includes('!historyReady?')&&supportClient.includes('Request history unavailable'));
assert(supportClient.includes("threadState[x.id]==='error'")&&supportClient.includes("threadState[x.id]!=='ready'"));
assert(supportClient.includes('submissionId.current??')&&supportClient.includes("'/api/support/messages?ticketId='+encodeURIComponent(id)"));
assert(supportInbox.includes('latest loaded requests (up to 100)')&&supportInbox.includes('visible.map(t=>'));
assert(adminPage.includes("supabase.rpc('is_admin')")&&adminPage.includes('result.error||result.count===null'));
assert(legalLayout.includes('headings.map(item=>')&&legalLayout.includes('href="#policy-top"'));
assert(p.includes('aria-invalid={Boolean(confirm&&password!==confirm)}'));
assert(c.includes('onClick={()=>setName(savedName)}'));

// Design-token ownership and shared feedback must not drift into another overlay.
const designGlobals=(fs.readFileSync('app/styles/tokens.css','utf8')+fs.readFileSync('app/styles/base.css','utf8')),designRevamp=styleSection('revamp-v2.css'),typographyMotion=styleSection('typography-motion.css');
assert(designGlobals.includes('--duration-press:140ms')&&designGlobals.includes('--motion-feedback:var(--duration-press)'));
assert(designGlobals.includes('--bv-ember:var(--orange)')&&designGlobals.includes('--press-scale:.97'));
assert(!designRevamp.includes('--duration-press:140ms')&&!designRevamp.includes('--cream:#f8f7f3'));
assert(shellCss.includes('--cream:#f8f7f3')&&shellCss.includes('--radius-control:8px'));
assert(componentCss.includes('transform var(--motion-feedback) var(--ease-out-quart)'));
assert(!typographyMotion.includes('.btn:active:not(:disabled){transform:scale(.96)}'));
const lateInteractionCss=styleSection('experience-polish.css');
assert(!lateInteractionCss.includes('--motion-feedback:')&&lateInteractionCss.includes('transition-duration:var(--motion-feedback)'));
assert(!/\.upload-surface\s+\.(?:upload-(?:drop|intake|choose|route|format-guide)|batch-)/.test(designRevamp),'Upload-specific presentation belongs to workflow and responsive owners');
const systemResponsive=styleSection('system/responsive.css');
assert(workflowCss.includes('minmax(280px,.85fr);gap:16px')&&workflowCss.includes('.upload-surface .upload-drop:focus-within')&&workflowCss.includes(".upload-surface .batch-files>li[data-stage='error']"));
assert(systemResponsive.includes('@media(max-width:920px){.upload-surface .upload-intake{grid-template-columns:minmax(0,1fr)}}')&&systemResponsive.includes('.upload-surface .upload-drop{min-height:246px;border-radius:14px}'));
assert(workflowCss.includes('@media(prefers-reduced-motion:reduce){.upload-surface .batch-files>li{animation:none;transform:none;filter:none}}'));
assert(workflowCss.includes('.upload-drop[data-dragging=true]')&&workflowCss.includes('var(--motion-feedback)'));
const tasksCss=read('app/components/WorkspaceTasks.module.css');
assert(uploadClient.includes('styles.batchPanel')&&uploadClient.includes('styles.batchFooter')&&uploadClient.includes('No files selected')&&uploadClient.includes('!processingReady||!entries.some'));
assert(read('app/(app)/ca/upload/page.tsx').includes('validClientDirectory(data,id)')&&read('app/(app)/ca/upload/page.tsx').includes('setWorkspaceId(data.workspaceId)'));
assert(processingStatus.includes('styles.processing')&&processingStatus.includes("compact?'processing-compact':styles.processing"));
assert(analytics.includes('styles.scopePanel')&&analytics.indexOf('id=\'spending-breakdown\'')<analytics.indexOf('More history when you need it'),'analytics results precede upgrade promotion');
assert(accountsPage.includes('styles.directoryRecords')&&budgetsPage.includes('styles.directoryRecords')&&budgetsPage.includes('styles.createDisclosure'));
assert(tasksCss.includes('grid-template-areas:"records editor"')&&tasksCss.includes('@media(max-width:660px)')&&tasksCss.includes('@media(prefers-reduced-motion:reduce)'));
assert(!designRevamp.includes('.legal-card .policy-index a{min-height:36px'));
assert(!designRevamp.includes('filter:blur(4px)')&&!designRevamp.includes('bv-opacity-in'),'state entrances avoid raster blur and are disabled for reduced motion');
assert(designRevamp.includes('animation:bv-state-reveal var(--duration-state) var(--ease-out-quart) both'));
const journeyMotionCss=read('app/components/FeatureJourneys.module.css');
assert(journeyMotionCss.includes('animation:journeyEnter var(--duration-sheet-in)')&&journeyMotionCss.includes('transform:scale(var(--press-scale))'),'public journey motion follows shared tokens');

// Category assignment must use stored IDs and authorized workspace options,
// not fabricate a spending purpose from payment rails or counterparties.
const personalCategoryApi=read('app/api/categories/route.ts');
const caCategoryApi=read('app/api/ca/categories/route.ts');
const transactionUpdate=read('app/api/transactions/[id]/route.ts');
const categoryMigration=read('database/supabase/migrations/20261122173116_statement_narration_categories.sql');
const personalTransactionPage=read('app/(app)/transactions/TransactionsView.tsx');
tsx('app/api/categories/route.ts');
tsx('app/api/ca/categories/route.ts');
tsx('app/api/transactions/[id]/route.ts');
assert(personalCategoryApi.includes('supabase.auth.getUser()'),
 'Personal category choices must require a session');
assert(personalCategoryApi.includes("select('id,name,kind').or('workspace_id.is.null,workspace_id.eq.'+workspace.id)"),
 'Personal category choices must include only global and owned categories');
assert(caCategoryApi.includes("rpc('get_user_ca_workspaces')")&&caCategoryApi.includes("workspace_id.eq.'+w.workspace_id"),
 'CA category choices must use the selected authorized practice');
assert(t.includes("value={row.category_id||''}")&&t.includes('categories.map(category=><option'),
 'The category dropdown must show persisted IDs and current workspace options');
assert(t.includes("update(row.id,{category_id:event.target.value||null})"),
 'Category edits must continue through the authorized transaction update API');
assert(transactionUpdate.includes("rpc('update_transaction_review'"),
 'Review edits must go through the validated database function');
assert(personalTransactionPage.includes("rpc('search_personal_transactions'"),
 'Personal transaction list must load server-filtered statement rows');
const recordWorkbenchCss=read('app/components/RecordWorkbench.module.css');
assert(personalTransactionPage.includes('aria-label="Transaction views"')&&personalTransactionPage.includes("new URLSearchParams(href(1).split('?')[1]||'')")&&personalTransactionPage.includes("params.delete('review');params.delete('flow')"),'quick views preserve other server filters and reset pagination');
const personalStatementsPage=read('app/(app)/statements/StatementsView.tsx');
assert(personalStatementsPage.includes('styles.recordPanel')&&personalStatementsPage.includes('<StatementCompleteness/>')&&personalStatementsPage.includes('<ExportControls/>'),'statement workbench keeps source checks and export');
assert(recordWorkbenchCss.includes('.views a[aria-current=page]')&&recordWorkbenchCss.includes('@media(max-width:660px)')&&recordWorkbenchCss.includes('@media(prefers-reduced-motion:reduce)'));
assert(categoryMigration.includes('new.category_id is null and new.category_source is null'),
 'Narration suggestions must not overwrite existing manual categories');
assert(categoryMigration.includes('new.review_required and new.category_review_required'),
 'Ambiguous narration must retain a human verification step');

console.log('PASS premium workspace section navigation, owner-gated settings, mobile ledger disclosures, CA source actions, verified overview metrics, readable cash-flow reports and scoped category display');

// Responsive controls preserve keyboard focus, local CSS module ownership and reduced motion.
assert(deskCss.includes('.invoiceDesk :global(.ca-invoices-detail)>.registerHeading')&&!deskCss.includes(':global(.ca-invoices-detail>.registerHeading)'));
assert(deskCss.includes('.desk .header>:not(:first-child)')&&deskCss.includes('.clientEditor :global(summary:focus-visible)'));
assert(tasksCss.includes('.createDisclosure>summary:focus-visible')&&tasksCss.includes('transition:border-color var(--motion-feedback)'));
assert(recordWorkbenchCss.includes('.views a{overflow-wrap:anywhere;text-align:center}'));
