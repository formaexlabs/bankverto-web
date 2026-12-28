const fs=require('node:fs');const assert=require('node:assert/strict');const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const {compile}=require('./support/cjs-ts-harness.cjs');
const coverage=compile('lib/enrichment-progress.ts');const errors=compile('lib/processing-errors.ts');
const status=compile('app/components/ProcessingStatus.tsx',{'./WorkspaceTasks.module.css':{default:{processing:'processing'}},'@/lib/enrichment-progress':coverage,'@/lib/processing-errors':errors,'@/lib/browser-clock':{useBrowserClock:()=>0}});
for(const errorCode of ['incomplete_ocr_table','incomplete_structured_extraction'])for(const staleStage of ['extracting','retrying','enriching','failed']){
 const html=renderToStaticMarkup(React.createElement(status.default,{status:'failed',stage:staleStage,progress:42,errorCode,compact:true}));
 assert.match(html,/Statement extraction failed/);assert.match(html,/Paused/);
 assert.doesNotMatch(html,/Stopped · action needed|42%|percent complete|processing-track|Estimating time|Processing stages/,'a terminal failure must not appear active or show anxious copy');
}
const agedHtml=renderToStaticMarkup(React.createElement(status.default,{status:'processing',stage:'extracting',progress:42,updatedAt:new Date(-33*86400000).toISOString()}));
assert.match(agedHtml,/Updated 33d ago/);
assert.doesNotMatch(agedHtml,/m ago/);
assert.equal(status.processingStage('extracting','completed',42),'completed');
assert.equal(status.processingStage('enriching','awaiting_input',68),'awaiting_input');
const active=renderToStaticMarkup(React.createElement(status.default,{status:'processing',stage:'extracting',progress:42}));
assert.match(active,/42 percent complete/);assert.match(active,/processing-track/);
const invalid=renderToStaticMarkup(React.createElement(status.default,{status:'processing',stage:'extracting',progress:NaN}));assert.doesNotMatch(invalid,/NaN/);
console.log('PASS terminal status wins over stale stages, has no progress bar/percentage, and active processing remains determinate');
for(const errorCode of ['ai_provider_unavailable','ai_provider_timeout','ai_provider_http_503','ai_provider_http_429']){
 const queued=renderToStaticMarkup(React.createElement(status.default,{status:'queued',stage:'retrying',progress:35,errorCode,attempts:3}));
 assert.match(queued,/Waiting for processing capacity/);
 assert.doesNotMatch(queued,/35%|percent complete|Estimating time|processing-stages/);
 assert.match(queued,/continue automatically/);
}
const rejected=renderToStaticMarkup(React.createElement(status.default,{status:'failed',stage:'extracting',progress:35,errorCode:'layout_inference_rejected'}));
assert.match(rejected,/Statement extraction failed/);
assert.doesNotMatch(rejected,/35%|processing-track/);
assert(errors.isRecoverableAIProviderError('ai_provider_unavailable'));
console.log('PASS queued provider retries are waiting states at 35%, and model rejection is an extraction failure');

// Unified 7/8-node extraction + semantic categorization states
const semRunning=renderToStaticMarkup(React.createElement(status.default,{
 status:'completed',
 stage:'completed',
 progress:100,
 semantic:{state:'running',consented:true,skipped:0},
}));
assert.doesNotMatch(semRunning,/Statement ready/,'must not flash Statement ready while semantic enrichment is running');
assert.match(semRunning,/Categorising transactions/);
assert.match(semRunning,/Extracted values are ready below while descriptions and categories finish\./);
assert.match(semRunning,/Step 8 of 8/);
assert.match(semRunning,/Categorise<span class="sr-only">, in progress<\/span>/);
assert.match(semRunning,/role="progressbar"/);

const semDone=renderToStaticMarkup(React.createElement(status.default,{
 status:'completed',
 stage:'completed',
 progress:100,
 semantic:{state:'done',consented:true,skipped:2},
}));
assert.match(semDone,/Statement ready/);
assert.match(semDone,/8 of 8 complete/);
assert.match(semDone,/AI descriptions &amp; categories ready/);
assert.match(semDone,/2 rows need manual review/);
assert.doesNotMatch(semDone,/Transaction descriptions &amp; categories/,'must not render duplicate separate card heading');

const semInterrupted=renderToStaticMarkup(React.createElement(status.default,{
 status:'completed',
 stage:'completed',
 progress:100,
 semantic:{state:'interrupted',consented:true,skipped:0,remaining:4,locked:false,retriesExhausted:false,onResume:()=>{}},
}));
assert.match(semInterrupted,/Statement ready · Categorisation paused/);
assert.match(semInterrupted,/Continue categorising/);
assert.match(semInterrupted,/4 rows remaining/);
assert.match(semInterrupted,/7 of 8/);
assert.match(semInterrupted,/Categorise<span class="sr-only">, paused<\/span>/);

const noSem=renderToStaticMarkup(React.createElement(status.default,{
 status:'completed',
 stage:'completed',
 progress:100,
 semantic:null,
}));
assert.match(noSem,/Statement ready/);
assert.match(noSem,/7 of 7 complete/);
assert.doesNotMatch(noSem,/8 of 8|Categorise/);

const unconsented=renderToStaticMarkup(React.createElement(status.default,{
 status:'completed',
 stage:'completed',
 progress:100,
 semantic:{state:'pending',consented:false,skipped:0},
}));
assert.match(unconsented,/Statement ready/);
assert.match(unconsented,/7 of 7 complete/);
assert.doesNotMatch(unconsented,/Categorising transactions|8 of 8|Categorise/);

const extractingWithExpected=renderToStaticMarkup(React.createElement(status.default,{
 status:'processing',
 stage:'extracting',
 progress:42,
 semanticExpected:true,
}));
assert.match(extractingWithExpected,/Step 3 of 8/);
assert.match(extractingWithExpected,/Categorise<span class="sr-only">, pending<\/span>/);

console.log('PASS unified 7/8-node semantic running, done, interrupted, unconsented, and extracting-expected states');
