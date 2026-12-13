const {styleSection}=require('./stylesheet-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

const read=path=>fs.readFileSync(path,'utf8');
const paths=[
 'app/(app)/reports/ReportsView.tsx',
 'app/(app)/merchant-memory/MerchantMemoryView.tsx',
 'app/(app)/ca/audit/AuditView.tsx',
 'app/(app)/ca/ledger/LedgerView.tsx',
 'app/(app)/ca/rules/RulesView.tsx',
 'app/(app)/ca/invoices/InvoicesView.tsx',
 'app/(app)/ca/documents/page.tsx',
];
for(const path of paths){
 const source=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(source.parseDiagnostics.length,0,
  path+' syntax errors: '+source.parseDiagnostics.map(x=>x.messageText).join('; '));
}

const reports=read(paths[0]);
assert(reports.includes('countsVerified=sourceCounts.every('));
const reportLoader=read('lib/personal-report.ts');
assert(reportLoader.includes("Number.isSafeInteger(v)&&v>=0")&&reportLoader.includes("r.error||!count(r.count)?null:r.count"));
for(let i=0;i<5;i++)assert(reports.includes('verifiedCount(sourceCounts['+i+'])'),'all five source counts show unavailable instead of invented zero');
assert(reports.includes('role="alert">Some workspace-wide source counts could not be verified.'));
assert(reports.includes('reports-page')&&reports.includes('report-quality-grid'));
assert(!reports.includes('<dd>{documents??0}</dd>'));

const memory=read(paths[1]);
assert(memory.includes('memoryError||categoriesError||!Array.isArray(memory)||!Array.isArray(categories)'),
 'The merchant library must not render empty on unavailable server records or categories');
assert(memory.includes('Saved corrections unavailable'));
assert(memory.includes('Retry loading corrections'));
assert(memory.includes('role="alert"'));
assert(!memory.includes('style={{marginTop:48}}'),'Use the shared document layout instead of ad-hoc inline spacing');

const audit=read(paths[2]);
assert(audit.includes('useSearchParams().toString()')&&audit.includes('<AuditView key={query} query={query}/>'),
 'The activity view must reset when navigating to a different practice');
assert(audit.includes('new URLSearchParams(query)')&&!audit.includes('window.location.search'),
 'The audit API request must use the selected practice from the current route');
assert(audit.includes('request.current?.abort()')&&audit.includes('AbortSignal.timeout(30000)'),
 'Stale activity requests must not replace a newly selected practice');
assert(audit.includes('Array.isArray(payload.events)')&&audit.includes('setVerified(true)'));
assert(audit.includes('!verified?<div className="empty-state"'),
 'An unavailable audit trail cannot be represented as no events');

for(const [file,name,collection] of [
 [paths[3],'Ledger','mappings'],[paths[4],'Rule','rules'],
]){
 const source=read(file);
 assert(source.includes('ready,setReady')&&source.includes('setReady(true)'),
  name+' library needs a positively verified read before editing');
 assert(source.includes('!ready?<section className="card" role="alert">'),
  name+' library failure cannot masquerade as the first-use empty state');
 assert(source.includes('Array.isArray('),
  name+' library must reject partial responses');
 assert(source.includes('if(busy||!ready')||source.includes('if(busy||loading||!ready'),
  name+' submit must reject writes before initial data is verified');
}
const invoices=read(paths[5]);
assert(invoices.includes('useSearchParams().toString()')&&invoices.includes('<CAInvoiceRegister key={query} query={query}/>'),
 'The CA invoice register must reset when the selected practice changes');
assert(invoices.includes("const suffix=query?'?'+query:''")&&!invoices.includes('window.location.search'),
 'Every CA invoice request must use the currently authorized practice scope');
assert(invoices.includes('setReady(true)')&&invoices.includes("if(!ready)return <main"),
 'Invoice register and counts are unavailable until its complete data is verified');
assert(invoices.includes('candidateError?<div className="status warn" role="alert">')&&invoices.includes('Retry payments'),
 'Failed candidate queries must not be mislabeled as no matching transactions');
assert(invoices.includes('request.current?.abort()')&&invoices.includes('AbortSignal.timeout(30000)'),
 'Previous practice invoice requests must not overwrite a new selection');

const documents=read(paths[6]);
assert(documents.includes('Array.isArray(data.documents)')&&documents.includes('Array.isArray(data.clients)'),
 'CA document lists must reject malformed results rather than show no statements');
assert(documents.includes('error&&docs.length===0?')&&documents.includes('Statements unavailable')&&documents.includes('role="alert"')&&documents.includes('Reload client statements'),
 'A failed CA documents fetch must show a retryable unavailable state rather than an empty list');
assert(documents.includes('{workspace&&!selectedClient?.deletion_started_at&&<Link'),
 'Do not show practice upload actions before authorized workspace context exists');

assert(styleSection('workspace-clarity.css').includes('.reports-page .report-summary'));
assert(styleSection('workspace-clarity.css').includes('@media (max-width: 660px)')&&styleSection('workspace-clarity.css').includes('.reports-page .report-summary'));
console.log('PASS specialist Personal/CA reports, corrections, audit, ledger, rules, invoices and statements: verified empty states, practice switching and responsive consistency');
