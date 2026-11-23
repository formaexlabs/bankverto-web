const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

const read=path=>fs.readFileSync(path,'utf8');
const paths=[
 'app/reports/page.tsx',
 'app/merchant-memory/page.tsx',
 'app/ca/audit/page.tsx',
 'app/ca/ledger/page.tsx',
 'app/ca/rules/page.tsx',
];
for(const path of paths){
 const source=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(source.parseDiagnostics.length,0,
  path+' syntax errors: '+source.parseDiagnostics.map(x=>x.messageText).join('; '));
}

const reports=read(paths[0]);
assert(reports.includes('countsVerified=sourceCounts.every('));
assert(reports.includes('Number.isSafeInteger(item.count)'));
for(const [field,error] of [
 ['documents','documentsError'],['completed','completedError'],
 ['failed','failedError'],['reviews','reviewsError'],['duplicates','duplicatesError'],
]){
 assert(reports.includes('verifiedCount('+field+','+error+')'),
  field+' failures must show an unavailable value, not an invented zero');
}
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
assert(read('app/styles/workspace-clarity.css').includes('.reports-page .report-summary'));
assert(read('app/styles/workspace-clarity.css').includes('@media(max-width:660px){.reports-page .report-summary'));
console.log('PASS specialist Personal/CA reports, corrections, audit, ledger and rules: safe empty states, workspace switching and responsive consistency');
