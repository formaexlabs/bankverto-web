import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const require=createRequire(import.meta.url),Module=require('node:module'),ts=require('typescript');
function compile(file){const m=new Module(file);m.paths=modulePaths;const original=m.require.bind(m);m.require=name=>name==='./upload-request'?compile('lib/upload-request.ts'):original(name);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports}
const modulePaths=require.resolve.paths('typescript');
const {prepareStatementUpload,uploadFailureMessage,fetchUploadState,uploadStateLabel}=compile('lib/upload-preparation.ts');

const originalFetch=globalThis.fetch;
const originalTimeout=globalThis.setTimeout;
const body=JSON.stringify({documentId:'same-document',sha256:'same-file'});
try{
 const timeouts=[];
 globalThis.setTimeout=(callback,ms,...args)=>{timeouts.push(ms);return originalTimeout(callback,ms,...args)};
 for(const firstFailure of [new DOMException('signal timed out','TimeoutError'),new TypeError('Failed to fetch'),502,503,504]){
  let calls=0,retries=0,quotaUses=0;
  const records=new Map();
  globalThis.fetch=async(url,options)=>{
   assert.equal(url,'/api/upload');assert.equal(options.method,'POST');assert.equal(options.body,body);
   assert.ok(options.signal instanceof AbortSignal);
   const id=JSON.parse(options.body).documentId;
   if(!records.has(id)){records.set(id,{jobId:'original-job'});quotaUses++;}
   calls++;
   if(calls===1){if(typeof firstFailure==='number')return new Response(null,{status:firstFailure});throw firstFailure;}
   return Response.json(records.get(id));
  };
  const response=await prepareStatementUpload(body,()=>retries++);
  assert.deepEqual(await response.json(),{jobId:'original-job'});
  assert.equal(calls,2);assert.equal(retries,1);assert.equal(quotaUses,1,'a lost response must reuse the committed record');
 }
 for(const status of [400,401,403,409,429]){
  let calls=0;
  globalThis.fetch=async()=>{calls++;return new Response(null,{status})};
  assert.equal((await prepareStatementUpload(body,()=>assert.fail('must not retry a rejected upload'))).status,status);
  assert.equal(calls,1);
 }
 let calls=0;
 globalThis.fetch=async()=>{calls++;throw new DOMException('signal timed out','TimeoutError')};
 await assert.rejects(()=>prepareStatementUpload(body,()=>{}),{name:'TimeoutError'});
 assert.equal(calls,2,'automatic retries are bounded');
 assert.ok(timeouts.every(ms=>ms===60000));
 const timeout=new DOMException('signal timed out','TimeoutError');
 assert.match(uploadFailureMessage(timeout,false),/same original file/);
 assert.doesNotMatch(uploadFailureMessage(timeout,false),/file is saved/);
 assert.match(uploadFailureMessage(timeout,true),/file is saved.*check its status/);
 assert.equal(uploadFailureMessage(new Error('Upload allowance reached.'),false),'Upload allowance reached.');
 console.log('PASS lost-response recovery, one quota use, rejected uploads, bounded retries and accurate transfer messages');
 // A timed-out preparation asks the server where the upload stands (by upload_request_id) BEFORE retrying,
 // reports that state, and the retry then reuses the committed record: one document, one quota use.
 {
  const key={workspaceId:'w',uploadRequestId:'r',sourceHash:'h'};
  for(const committed of ['transfer_in_progress','finalization_pending','dispatched']){
   const events=[];let posts=0,quotaUses=0;let record=null;
   globalThis.fetch=async(url,options)=>{
    if(String(url).startsWith('/api/upload/status')){events.push('probe');return Response.json({state:record?committed:'preparation_pending'})}
    events.push('post');posts++;
    if(!record){record={jobId:'job-1'};quotaUses++}
    if(posts===1)throw new DOMException('signal timed out','TimeoutError');
    return Response.json(record);
   };
   const states=[];
   const probe=signal=>fetchUploadState(key,signal);
   const response=await prepareStatementUpload(body,()=>events.push('retry'),undefined,{probe,onState:state=>states.push(state),pendingWaitMs:0});
   assert.deepEqual(await response.json(),{jobId:'job-1'});
   assert.deepEqual(events,['post','probe','retry','post'],'status is checked after the timeout and before the retry');
   assert.deepEqual(states,[committed]);
   assert.equal(quotaUses,1,'the retry converges on the committed record');
  }
  // Nothing committed yet: the pending state is re-checked once, then the retry proceeds.
  {
   let posts=0,probes=0;const states=[];
   globalThis.fetch=async url=>{
    if(String(url).startsWith('/api/upload/status')){probes++;return Response.json({state:probes>1?'transfer_in_progress':'preparation_pending'})}
    posts++;if(posts===1)throw new DOMException('signal timed out','TimeoutError');return Response.json({jobId:'j'});
   };
   await prepareStatementUpload(body,()=>{},undefined,{probe:signal=>fetchUploadState(key,signal),onState:state=>states.push(state),pendingWaitMs:1});
   assert.equal(probes,2);assert.deepEqual(states,['preparation_pending','transfer_in_progress']);assert.equal(posts,2);
  }
  // A failing status check never blocks the idempotent retry.
  {
   let posts=0;
   globalThis.fetch=async url=>{
    if(String(url).startsWith('/api/upload/status'))return new Response(null,{status:503});
    posts++;if(posts===1)throw new TypeError('Failed to fetch');return Response.json({jobId:'j'});
   };
   const states=[];
   const response=await prepareStatementUpload(body,()=>{},undefined,{probe:signal=>fetchUploadState(key,signal),onState:state=>states.push(state),pendingWaitMs:0});
   assert.equal(response.status,200);assert.equal(posts,2);assert.deepEqual(states,[]);
  }
  // Rejections are never probed or retried; a keyless caller behaves exactly as before.
  {
   let probes=0;
   globalThis.fetch=async url=>{if(String(url).startsWith('/api/upload/status')){probes++;}return new Response(null,{status:409})};
   assert.equal((await prepareStatementUpload(body,()=>assert.fail('no retry'),undefined,{probe:async()=>{probes++;return null}})).status,409);
   assert.equal(probes,0);
  }
  assert.equal(uploadStateLabel('preparation_pending'),'Preparing upload record…');
  assert.equal(uploadStateLabel('transfer_in_progress'),'Upload record found · resuming file transfer…');
  assert.equal(uploadStateLabel('finalization_pending'),'File received · finishing up…');
  assert.notEqual(uploadStateLabel('preparation_pending'),uploadStateLabel('transfer_in_progress'));
  assert.notEqual(uploadStateLabel('transfer_in_progress'),uploadStateLabel('finalization_pending'));
 }
 console.log('PASS preparation timeouts check status by upload_request_id first, report distinct states, and retries stay idempotent');

}finally{
 globalThis.fetch=originalFetch;globalThis.setTimeout=originalTimeout;
}
