const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const calls=[];
let queueOptions;
function compile(file){
  const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
  const base=mod.require.bind(mod);
  mod.require=key=>key==='@vercel/queue'?{handleCallback:(fn,opts)=>{queueOptions=opts;return fn;}}:
    key==='@/lib/processing/semantic-job'?{processUnifiedSemanticDelivery:async(...args)=>{calls.push(args);return 'complete';}}:base(key);
  mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
  return mod.exports;
}
(async()=>{
  const {POST}=compile('app/api/queues/semantic-enrichment/route.ts');
  const documentId='11111111-1111-4111-8111-111111111111',dispatchId='22222222-2222-4222-8222-222222222222';
  await assert.rejects(POST({documentId}),/invalid_semantic_message/);
  await assert.rejects(POST({documentId,dispatchId,narration:'private'}),/invalid_semantic_message/);
  assert.equal(calls.length,0);
  await POST({documentId,dispatchId});assert.deepEqual(calls,[[documentId,dispatchId]]);
  assert.equal(queueOptions.visibilityTimeoutSeconds,300);
  assert.deepEqual(queueOptions.retry(Error('invalid_semantic_message'),{deliveryCount:1}),{acknowledge:true});
  assert.deepEqual(queueOptions.retry(Error('temporary'),{deliveryCount:1}),{afterSeconds:60});
  assert.deepEqual(queueOptions.retry(Error('temporary'),{deliveryCount:3}),{acknowledge:true});
  console.log('PASS semantic callback payload/fencing interface, and bounded retries (mock platform)');
})().catch(e=>{console.error(e);process.exitCode=1});
