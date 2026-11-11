// Offline queue-consumer contract / bounded synthetic burst.
// No Vercel message publication, customer data, database writes or Cloudflare calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const registered = [];
function compile(file) {
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = key => key === '@vercel/queue'
    ? {handleCallback: (fn, opts) => {registered.push({fn, opts});return fn;}}
    : key === '@/lib/billing-readiness'
      ? {serviceBridgeConfiguration: () => ({base:'https://test-worker.modal.run',headers:{Authorization:'Bearer modal-fixture','Modal-Key':'fixture'}})}
      : original(key);
  mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText,file);
  return mod.exports;
}
const oldModalFlag = process.env.BANKVERTO_MODAL_OCR_ENABLED;
const oldFetch = globalThis.fetch;
const oldUrl = process.env.PROCESSING_API_URL;
const oldSecret = process.env.QUEUE_CONSUMER_SECRET;
const token = 'non-production-fixture-token';
const job = '11111111-1111-4111-8111-111111111111';
const message = {jobId:job,dispatchToken:token};
let calls = 0, payloads = [];
function serverReply(status,code=200) {
  globalThis.fetch = async (url,init) => {
    calls++;
    payloads.push({url:String(url),method:init.method,
      body:JSON.parse(init.body),authorized:init.headers.Authorization});
    return new Response(JSON.stringify({status}),{
      status:code,headers:{'Content-Type':'application/json'}
    });
  };
}
(async()=>{
  delete process.env.BANKVERTO_MODAL_OCR_ENABLED;
  process.env.PROCESSING_API_URL = 'https://processing.invalid/';
  process.env.QUEUE_CONSUMER_SECRET = 'test-only';
  const {POST} = compile('app/api/queues/process/route.ts');
  assert.equal(typeof POST,'function');
  assert.equal(registered.length,1);
  const retry=registered[0].opts.retry;
  assert.equal(registered[0].opts.visibilityTimeoutSeconds,360);
  assert.equal(retry(new Error('processing_continue')).afterSeconds,1);
  assert.equal(retry(new Error('processing_worker_failed')).afterSeconds,30);
  const priority=fs.readFileSync('app/api/queues/process-priority/route.ts','utf8');
  assert.match(priority,/export\s*\{\s*POST\s*\}\s*from\s*['"]\.\.\/process\/route['"]/);
  const routes=JSON.parse(fs.readFileSync('vercel.json','utf8')).functions;
  assert.equal(routes['app/api/queues/process/route.ts'].experimentalTriggers[0].topic,'bankverto-processing');
  assert.equal(routes['app/api/queues/process-priority/route.ts'].experimentalTriggers[0].topic,'bankverto-processing-priority');
  await assert.rejects(POST({}),/invalid_queue_message/);
  serverReply('completed');
  await POST(message);
  assert.deepEqual(payloads.at(-1).body,{job_id:job,dispatch_token:token});
  assert.equal(payloads.at(-1).method,'POST');
  assert.equal(payloads.at(-1).url,'https://processing.invalid/v1/internal/worker');
  assert.equal(payloads.at(-1).authorized,'Bearer test-only');
  for(const status of ['completed','already_completed','terminal','partial','awaiting_input','paused']){
    serverReply(status);await POST(message);
  }
  for(const status of ['continuing','idle']){
    serverReply(status);
    await assert.rejects(POST(message),/processing_continue/);
  }
  serverReply('completed',503);
  await assert.rejects(POST(message),/processing_worker_failed/);
  serverReply('garbage');
  await assert.rejects(POST(message),/invalid_worker_response/);
  calls=0; payloads=[];
  serverReply('completed');
  const concurrent = 128;
  const completions=await Promise.all(Array.from({length:concurrent},()=>POST(message)));
  assert.equal(completions.length,concurrent);
  assert.equal(calls,concurrent);
  assert.equal(payloads.length,concurrent);
  assert(payloads.every(p=>p.url==='https://processing.invalid/v1/internal/worker'&&p.authorized==='Bearer test-only'));
  process.env.BANKVERTO_MODAL_OCR_ENABLED = 'true';
  calls=0; payloads=[];
  serverReply('completed');
  await POST(message);
  assert.equal(calls,1);
  assert.equal(payloads[0].url,'https://test-worker.modal.run/v1/internal/modal-worker');
  assert.deepEqual(payloads[0].body,{job_id:job,dispatch_token:token});

  const fallbackUrls=[];
  globalThis.fetch=async(url)=>{
    fallbackUrls.push(String(url));
    return Response.json({status:fallbackUrls.length===1?'legacy':'completed'});
  };
  await POST(message);
  assert.deepEqual(fallbackUrls,[
    'https://test-worker.modal.run/v1/internal/modal-worker',
    'https://processing.invalid/v1/internal/worker',
  ]);
  console.log('PASS both lanes share consumer; status, retry, authorization, and 128-message mock burst');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
  globalThis.fetch = oldFetch;
  if(oldModalFlag===undefined)delete process.env.BANKVERTO_MODAL_OCR_ENABLED; else process.env.BANKVERTO_MODAL_OCR_ENABLED=oldModalFlag;
  if(oldUrl===undefined)delete process.env.PROCESSING_API_URL; else process.env.PROCESSING_API_URL=oldUrl;
  if(oldSecret===undefined)delete process.env.QUEUE_CONSUMER_SECRET; else process.env.QUEUE_CONSUMER_SECRET=oldSecret;
});
