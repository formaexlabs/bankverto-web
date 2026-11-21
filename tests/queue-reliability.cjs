// Offline queue-consumer contract / bounded synthetic burst.
// No Vercel message publication, customer data, database writes or Cloudflare calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const registered = [];
const visionCalls = [];
let visionStatus = 'completed';
function compile(file) {
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = key => key === '@vercel/queue'
    ? {handleCallback: (fn, opts) => {registered.push({fn, opts});return fn;}}
    : key === '@/lib/billing-readiness'
      ? {serviceBridgeConfiguration: () => ({base:'https://test-worker.modal.run',headers:{Authorization:'Bearer modal-fixture','Modal-Key':'fixture'}})}
      : key === '@/lib/processing-cloudflare-job'
        ? {runCloudflarePdfJob: async message => {visionCalls.push(message);return visionStatus;}}
        : original(key);
  mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText,file);
  return mod.exports;
}
const oldFetch = globalThis.fetch;
const oldFeatureFlag = process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING;
const token = 'synthetic-dispatch-token';
const job = '11111111-1111-4111-8111-111111111111';
const message = {jobId:job,dispatchToken:token};
const calls = [];
function serverReply(status, code=200, delay) {
  globalThis.fetch = async (url,init) => {
    calls.push({url:String(url), body:JSON.parse(init.body), headers:init.headers, redirect:init.redirect});
    return Response.json({status,retry_after_seconds:delay},{status:code});
  };
}
(async()=>{
  process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING = 'false';
  const {POST} = compile('app/api/queues/process/route.ts');
  assert.equal(registered.length,1);
  const {retry,visibilityTimeoutSeconds}=registered[0].opts;
  assert.equal(visibilityTimeoutSeconds,60);
  assert.equal(retry(new Error('offline')).afterSeconds,30);
  assert.match(fs.readFileSync('app/api/queues/process-priority/route.ts','utf8'),/from ['"]\.\.\/process\/route['"]/);
  await assert.rejects(POST({}),/invalid_queue_message/);
  assert.equal(calls.length,0);
  for(const status of ['completed','terminal']){
    serverReply(status);
    await POST(message);
  }
  serverReply('deferred',200,60);
  await assert.rejects(POST(message),error=>retry(error).afterSeconds===60);
  serverReply('deferred',200,99999);
  await assert.rejects(POST(message),error=>retry(error).afterSeconds===900);
  serverReply('completed',503);
  await assert.rejects(POST(message),/modal_dispatch_failed/);
  serverReply('garbage');
  await assert.rejects(POST(message),/invalid_worker_response/);
  for(const call of calls){
    assert.equal(call.url,'https://test-worker.modal.run/v1/internal/dispatch');
    assert.equal(call.headers.Authorization,'Bearer modal-fixture');
    assert.equal(call.redirect,'error');
    assert.deepEqual(call.body,{job_id:job,dispatch_token:token});
  }
  const gemmaMessage = {...message,processor:'cloudflare-pdf'};
  await assert.rejects(POST(gemmaMessage),/cloudflare_worker_not_enabled/);
  process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING = 'true';
  const {POST: visionPost} = compile('app/api/queues/process/route.ts');
  const vision = registered.at(-1).opts;
  assert.equal(vision.visibilityTimeoutSeconds,300);
  const modalCallCount = calls.length;
  await visionPost(gemmaMessage);
  assert.deepEqual(visionCalls,[message]);
  visionStatus='deferred';
  await assert.rejects(visionPost(gemmaMessage),error=>vision.retry(error).afterSeconds===30);
  assert.equal(calls.length,modalCallCount);
  console.log('PASS legacy and Gemma queue dispatch, visibility timeouts, retries and provider isolation');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{
  globalThis.fetch=oldFetch;
  if(oldFeatureFlag===undefined)delete process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING;
  else process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING=oldFeatureFlag;
});
