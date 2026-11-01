import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const require=createRequire(import.meta.url),Module=require('node:module'),ts=require('typescript');
function compile(file){const m=new Module(file);m.paths=modulePaths;const original=m.require.bind(m);m.require=name=>name==='./upload-request'?compile('lib/upload-request.ts'):original(name);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports}
const modulePaths=require.resolve.paths('typescript');
const {prepareStatementUpload,uploadFailureMessage}=compile('lib/upload-preparation.ts');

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
}finally{
 globalThis.fetch=originalFetch;globalThis.setTimeout=originalTimeout;
}
