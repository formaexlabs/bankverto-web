const {styleSection}=require('./stylesheet-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

const read=path=>fs.readFileSync(path,'utf8');
const paths=[
 'app/(app)/reports/ReportsView.tsx',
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

const documents=read(paths[1]);
assert(documents.includes('Array.isArray(data.documents)')&&documents.includes('Array.isArray(data.clients)'),
 'CA document lists must reject malformed results rather than show no statements');
assert(documents.includes('error&&docs.length===0?')&&documents.includes('Statements unavailable')&&documents.includes('role="alert"')&&documents.includes('Reload client statements'),
 'A failed CA documents fetch must show a retryable unavailable state rather than an empty list');
assert(documents.includes('{workspace&&!selectedClient?.deletion_started_at&&<Link'),
 'Do not show practice upload actions before authorized workspace context exists');

assert(styleSection('workspace-clarity.css').includes('.reports-page .report-summary'));
assert(styleSection('workspace-clarity.css').includes('@media (max-width: 660px)')&&styleSection('workspace-clarity.css').includes('.reports-page .report-summary'));
console.log('PASS specialist Personal reports and CA documents: verified empty states, practice switching and responsive consistency');
