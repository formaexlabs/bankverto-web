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
const detailPath='app/(app)/statements/[id]/StatementProcessing.tsx';
const dashboardPath='app/(app)/dashboard/DashboardLive.tsx';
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

// Queue delivery may be deferred, but a partially parsed statement must not
// start a second paid extraction without an explicit user recovery decision.
const worker=read('lib/processing/statement-job.ts');
const consumer=read('app/api/queues/process/route.ts');
assert(worker.includes('if (!isSafeContinuation(job,planSummary))')&&worker.includes('Processing stopped after reading started. Start processing to retry manually.'),
 'Previously started paid reads must stop unless durable continuation is verified');
assert(worker.includes("rpc('yield_processing_job',lease)")&&worker.includes('async function yieldJob()'),
 'Only a completed checkpoint can authorize continuation');
assert(worker.includes('if (!paidReadingStarted && job.attempts < 5 &&'),
 'Automatic retry must be bounded and restricted to failures before paid reading');
assert(worker.includes("'source_lookup_unavailable', 'source_download_unavailable','statement_notice_lookup_unavailable'"),
 'Only transient source-access failures should qualify for pre-read retry');
assert(worker.includes("await update('queued', 'retrying', 5, 'processing_retry'"),
 'Safe pre-read failures may remain queued with their original job identity');
assert(worker.includes('paidReadingStarted = true;'),
 'The reading boundary must be set before any parser is invoked');
assert(consumer.includes("if (result === 'deferred') throw new Error('processing_deferred')"),
 'A deferred message uses platform delivery retry, not a new user job');
assert(consumer.includes("error instanceof Error&&error.message==='processing_continued'?5:30"),
 'Only a checkpoint handoff redelivers quickly; every other deferral keeps the bounded 30 second delay');
assert(consumer.includes("if (result !== 'continued') return;")&&consumer.includes('ocr-next:${metadata.messageId}'),
 'A checkpoint handoff publishes one new, deduplicated continuation message');

// The queue is the only automatic orchestrator.
const statusView=read('app/components/ProcessingStatus.tsx');
assert(!statusView.includes('fetch(')&&!statusView.includes('/api/process'),
 'The progress component is strictly read-only');
assert.equal((detail.match(/fetch\('\/api\/process'/g)||[]).length,1,
 'Statement detail has a single POST site, inside the explicit handler');
assert(!detail.includes('visibilitychange')&&!detail.includes('setInterval'),
 'No timer or visibility listener may dispatch processing');
assert(!read('app/api/process/route.ts').includes('statement-job'),
 'The dispatch route never runs extraction inline');

console.log('PASS failed processing is manual-only; safe pre-reading queue retry, status polling and one in-flight guard remain');
