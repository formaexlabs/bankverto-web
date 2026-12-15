// Offline queue-consumer contract / bounded synthetic burst.
// No Vercel message publication, customer data, database writes or Cloudflare calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const registered = [];
const visionCalls = [],lanes=[],sent=[];
let visionStatus = 'completed';
function compile(file) {
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = key => key === '@vercel/queue'
    ? {handleCallback: (fn, opts) => {registered.push({fn, opts});return fn;},send:async(topic,payload,options)=>{sent.push({topic,payload,options});}}
    : key === '@/lib/processing/statement-job'
      ? {runCloudflarePdfJob: async ({jobId,dispatchToken},reader,priority) => {visionCalls.push({jobId,dispatchToken});lanes.push([Boolean(reader),priority]);return visionStatus;}}
      : key==='@/lib/processing/native-import'?{decodeStatementGrid(){}}:original(key);
  mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText,file);
  return mod.exports;
}
const message={jobId:'11111111-1111-4111-8111-111111111111',dispatchToken:'synthetic-dispatch-token'};
(async()=>{
  const {POST} = compile('app/api/queues/process/route.ts');
  assert.equal(registered.length,1);
  const {retry,visibilityTimeoutSeconds}=registered[0].opts;
  assert.equal(visibilityTimeoutSeconds,300);
  const priority=compile('app/api/queues/process-priority/route.ts').POST;
  const native=compile('app/api/queues/process-native/route.ts').POST;
  const nativePriority=compile('app/api/queues/process-native-priority/route.ts').POST;
  await assert.rejects(POST({}),/invalid_queue_message/);
  assert.equal(visionCalls.length,0);
  await POST(message);
  await POST({...message,processor:'cloudflare-pdf'});
  assert.deepEqual(visionCalls,[message,message]);
  await priority(message);await native(message);await nativePriority(message);
  assert.deepEqual(lanes,[[false,false],[false,false],[false,true],[true,false],[true,true]]);
  visionStatus='deferred';
  await assert.rejects(POST(message),error=>retry(error).afterSeconds===30);
  // A checkpoint handoff already saved verified pages: redeliver quickly, never after the long contention delay.
  visionStatus='continued';
  for(const route of ['process','process-priority','process-native','process-native-priority']){
    const handler=compile('app/api/queues/'+route+'/route.ts').POST;
    const {retry:routeRetry}=registered.at(-1).opts;
    await assert.rejects(handler(message),error=>error.message==='processing_continued'&&routeRetry(error).afterSeconds===5,route);
    visionStatus='deferred';
    await assert.rejects(handler(message),error=>error.message==='processing_deferred'&&routeRetry(error).afterSeconds===30,route);
    visionStatus='continued';
  }
  // OCR continuations are published as NEW messages: redelivery would burn the 100-delivery
  // limit and the 24 h retention that a 1,000-page statement needs more than once over.
  for(const [route,topic,delay,status] of [
    ['process','bankverto-ocr-standalone',2,'continued'],
    ['process-priority','bankverto-ocr-standalone-priority',2,'continued']]){
    visionStatus=status;sent.length=0;
    const handler=compile('app/api/queues/'+route+'/route.ts').POST;
    await handler(message,{messageId:'msg-1'});
    assert.equal(sent.length,1,route+' '+status);
    assert.equal(sent[0].topic,topic);
    assert.deepEqual(sent[0].payload,message);
    assert.equal(sent[0].options.delaySeconds,delay);
    assert.equal(sent[0].options.idempotencyKey,'ocr-next:msg-1','a replay of the same message cannot fork the chain');
  }
  // A busy lease/slot keeps the bounded redelivery (no unbounded chains, no duplicate pollers).
  visionStatus='deferred';sent.length=0;
  await assert.rejects(()=>compile('app/api/queues/process/route.ts').POST(message,{messageId:'msg-3'}),/processing_deferred/);
  assert.equal(sent.length,0);
  visionStatus='completed';sent.length=0;
  await compile('app/api/queues/process/route.ts').POST(message,{messageId:'msg-2'});
  assert.equal(sent.length,0,'a finished job publishes nothing');
  assert.equal(registered[0].opts.retry(new Error('unexpected')).afterSeconds,30,'unknown failures keep the conservative delay');
  console.log('PASS four isolated queue topics preserve lane, including pre-cutover messages');
})().catch(error=>{console.error(error);process.exitCode=1});
