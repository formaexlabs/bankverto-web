const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');

// Failed processing must never dispatch a paid request on mount, on a polling
// refresh, or when a user merely opens the overview or statement detail.
const read=path=>fs.readFileSync(path,'utf8');
function parse(path){
 const source=ts.createSourceFile(path,read(path),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(source.parseDiagnostics.length,0,
  path+' TSX parser errors: '+source.parseDiagnostics.map(d=>d.messageText).join('; '));
}
const detailPath='app/statements/[id]/StatementProcessing.tsx';
const dashboardPath='app/dashboard/DashboardLive.tsx';
parse(detailPath);
parse(dashboardPath);
const detail=read(detailPath),dashboard=read(dashboardPath);
assert(!detail.includes('canAutoResumeJob')&&!detail.includes('autoRecoveryStorageKey'),
 'The statement page must not import the retired auto-recovery dispatcher');
assert(!detail.includes("localStorage.setItem(key, 'started')"),
 'Automatic retry markers must not be written during statement render');
assert(!detail.includes('recoveryStarted.current'),
 'An infrastructure repair is not permission to silently restart a paid job');
assert(detail.includes('if (!active) return;'),
 'Terminal failed jobs must not poll indefinitely');
assert(detail.includes('requestInFlight.current'),
 'User-requested processing requires a synchronous duplicate submission guard');
assert(detail.includes('function resume(event: React.FormEvent<HTMLFormElement>)'),
 'Recovery must remain an explicit user-submitted form');
assert.equal((detail.match(/void startProcessing\(\)/g)||[]).length,1,
 'Only the explicit resume handler may dispatch processing');
assert(detail.includes('<form onSubmit={resume}'),
 'The recovery form is reachable from statement detail');
assert(!dashboard.includes("fetch('/api/process'")&&!dashboard.includes('retryJob('),
 'Opening the dashboard must never dispatch failed jobs');
assert(!dashboard.includes('recoveredJobs')&&!dashboard.includes('platform_schema_recovered'),
 'Dashboard infrastructure recoveries are not automatically retried');
assert(dashboard.includes("startVisiblePolling(refresh,5000"),
 'Dashboard continues to show job progress through read-only polling');
assert(dashboard.includes('>Review issue</Link>'),
 'Failed jobs must link to an explanation, not directly submit a retry');
console.log('PASS failed processing is manual-only; status polling and one in-flight guard remain');
