const assert=require('node:assert/strict');const fs=require('node:fs');
const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const {compile}=require('./support/cjs-ts-harness.cjs');
const nav=fs.readFileSync('app/components/AppNav.tsx','utf8');
assert(!nav.includes('setCaUpload('),'CA upload navigation must derive exclusively from route, not stale local state');
assert(nav.includes('pathname==="/upload"&&new URLSearchParams(search).get("ca")==="1"'));
const Status=compile('app/components/ProcessingStatus.tsx',{'./WorkspaceTasks.module.css':{default:{processing:'fixture-processing'}},'@/lib/enrichment-progress':compile('lib/enrichment-progress.ts'),'@/lib/processing-errors':compile('lib/processing-errors.ts'),'@/lib/browser-clock':{useBrowserClock:()=>0}}).default;
// A first-time queue is not a resume; the label follows real attempts/continuations, never the percentage.
for(const progress of [0,5,35])for(const stage of ['queued','retrying','extracting']){
 const fresh=renderToStaticMarkup(React.createElement(Status,{status:'queued',stage,progress}));
 assert.match(fresh,/Queued for AI extraction/);
 assert.doesNotMatch(fresh,/Waiting to resume processing|Uploading|percent complete|Estimating time/);
}
for(const progress of [0,5,35])for(const stage of ['queued','retrying','extracting']){
 const html=renderToStaticMarkup(React.createElement(Status,{status:'queued',stage,progress,attempts:2}));
 assert.match(html,/Waiting to resume processing/);
 assert.match(html,/continue automatically when capacity is available/);
 assert.doesNotMatch(html,/Uploading|percent complete|processing-stages|Estimating time/,'queued jobs cannot imply an active transfer or extraction');
}
// After a checkpoint handoff the job is queued but has real saved pages: show them, not an empty queue.
for(const progress of [30,46,58]){
 const html=renderToStaticMarkup(React.createElement(Status,{status:'queued',stage:'continuing',progress}));
 assert.match(html,/Continuing with saved pages/);
 assert.match(html,/Pages already read are saved/);
 assert.match(html,new RegExp(progress+'%'),'saved progress stays visible while the next batch starts');
 assert.match(html,/Step \d of 7/);
 assert.doesNotMatch(html,/Waiting to resume processing|Queued</,'a handoff is not a stalled queue');
}
// Without real saved pages a continuing stage keeps the conservative queued presentation.
assert.match(renderToStaticMarkup(React.createElement(Status,{status:'queued',stage:'continuing',progress:5,attempts:2})),/Waiting to resume processing/);
assert.match(renderToStaticMarkup(React.createElement(Status,{status:'processing',stage:'continuing',progress:46})),/Extracting transactions with AI/);
const uploading=renderToStaticMarkup(React.createElement(Status,{status:'queued',stage:'awaiting_upload',progress:0}));
assert.match(uploading,/Waiting for the source file/,'an actual unfinished upload retains its own state');
assert.doesNotMatch(uploading,/Waiting to resume processing/);
console.log('PASS queued statement status and CA upload route active-state consistency');
