const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const calls=[];
let queueOptions,cronCalls=0,cronResult={sent:1,interrupted:0,failed:0,disabled:false};
function compile(file){
  const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
  const base=mod.require.bind(mod);
  mod.require=key=>key==='@vercel/queue'?{handleCallback:(fn,opts)=>{queueOptions=opts;return fn;}}:
    key==='@/lib/processing/semantic-job'?{processUnifiedSemanticDelivery:async(...args)=>{calls.push(args);return 'complete';},reconcileSemanticDispatches:async()=>{cronCalls++;return cronResult;}}:base(key);
  mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
  return mod.exports;
}
(async()=>{
  const {POST}=compile('app/api/queues/semantic-enrichment/route.ts');
  const {GET}=compile('app/api/cron/semantic-recovery/route.ts');
  const documentId='11111111-1111-4111-8111-111111111111',dispatchId='22222222-2222-4222-8222-222222222222';
  await assert.rejects(POST({documentId}),/invalid_semantic_message/);
  await assert.rejects(POST({documentId,dispatchId,narration:'private'}),/invalid_semantic_message/);
  assert.equal(calls.length,0);
  await POST({documentId,dispatchId});assert.deepEqual(calls,[[documentId,dispatchId]]);
  assert.equal(queueOptions.visibilityTimeoutSeconds,300);
  assert.deepEqual(queueOptions.retry(Error('invalid_semantic_message'),{deliveryCount:1}),{acknowledge:true});
  assert.deepEqual(queueOptions.retry(Error('temporary'),{deliveryCount:1}),{afterSeconds:60});
  assert.deepEqual(queueOptions.retry(Error('temporary'),{deliveryCount:3}),{acknowledge:true});
  const previous=process.env.CRON_SECRET;
  try{
    process.env.CRON_SECRET='synthetic-cron-test-secret';
    const request=auth=>new Request('https://example.invalid/api/cron/semantic-recovery',{headers:auth?{authorization:auth}:{}});
    assert.equal((await GET(request())).status,401);
    assert.equal((await GET(request('Bearer incorrect'))).status,401);
    assert.equal(cronCalls,0);
    const ok=await GET(request('Bearer '+process.env.CRON_SECRET));
    assert.equal(ok.status,200);assert.equal(cronCalls,1);assert.equal((await ok.json()).sent,1);
    cronResult={...cronResult,failed:1};
    assert.equal((await GET(request('Bearer '+process.env.CRON_SECRET))).status,503);
  }finally{if(previous===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=previous;}
  console.log('PASS semantic callback payload/fencing interface, bounded retries, and cron secret/auth/error response contract (mock platform)');
})().catch(e=>{console.error(e);process.exitCode=1});
