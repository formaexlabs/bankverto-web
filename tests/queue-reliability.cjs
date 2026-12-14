// Offline queue-consumer contract / bounded synthetic burst.
// No Vercel message publication, customer data, database writes or Cloudflare calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const registered = [];
const visionCalls = [],lanes=[];
let visionStatus = 'completed';
function compile(file) {
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = key => key === '@vercel/queue'
    ? {handleCallback: (fn, opts) => {registered.push({fn, opts});return fn;}}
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
  assert.equal(registered[0].opts.retry(new Error('unexpected')).afterSeconds,30,'unknown failures keep the conservative delay');
  console.log('PASS four isolated queue topics preserve lane, including pre-cutover messages');
})().catch(error=>{console.error(error);process.exitCode=1});
