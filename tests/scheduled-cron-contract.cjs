const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
let handler,retry;
let sends=[],requests=[],pending=[],accepted=new Set(),scheduled=[],exported=[];
let failTopic='',failAck=false,ackReply=true,malformed=false;
let reconcileCalls=0,reconcile;
const semanticOk=async()=>({sent:2,interrupted:0,failed:0,disabled:false});
const semantic={reconcileSemanticDispatches:()=>{reconcileCalls++;return reconcile();}};
reconcile=semanticOk;
const queue={
 send:async(topic,body,options)=>{
  sends.push({topic,body,options});
  if(failTopic===topic)throw Error('queue outage');
  if(accepted.has(options.idempotencyKey))return;
  accepted.add(options.idempotencyKey);
  if(topic==='bankverto-export-schedules')scheduled.push(body);
  else exported.push(body.exportId);
 },
 handleCallback:(fn,options)=>{handler=fn;retry=options.retry;return ()=>Response.json({});},
};
function load(path){
 const mod=new Module(path,module);mod.filename=path;mod.paths=module.paths;
 const native=mod.require.bind(mod);mod.require=name=>name==='@/lib/supabase/service-admin'?database:name==='@/lib/india'?{indiaCalendarDate:()=>'2026-12-13'}:name==='@vercel/queue'?queue:name==='@/lib/processing/semantic-job'?semantic:native(name);
 mod._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
 }).outputText,path);return mod.exports;
}
const oldSecret=process.env.CRON_SECRET;
process.env.CRON_SECRET='a-secret-of-at-least-32-characters';
const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0');
const database={
 serviceAdminConfigured:()=>true,
 createServiceAdmin:()=>({rpc:(procedure,args)=>({abortSignal:async signal=>{
  assert(signal instanceof AbortSignal);
  requests.push({procedure,args});
  if(procedure==='ack_scheduled_export_dispatch'){
   if(failAck)return {error:new Error('temporary failure')};
   assert.equal(args.p_export,pending[0]);
   pending.shift();
   return {data:ackReply};
  }
  assert.equal(procedure,'claim_due_export_schedule');
  if(malformed)return {data:{status:'ready',exportId:'not-a-uuid'}};
  if(pending[0]==='skip'){pending.shift();return {data:{status:'skipped'}};}
  return {data:pending.length?{status:'ready',exportId:pending[0]}:{status:'idle'}};
 }})}),
};
const {GET}=load('app/api/cron/exports/route.ts');
load('app/api/queues/export-schedules/route.ts');
const call=(secret='a-secret-of-at-least-32-characters')=>GET(new Request('https://bankverto.test/api/cron/exports',{headers:{Authorization:'Bearer '+secret}}));
const consume=(message={version:1},messageId='opaque-message')=>handler(message,{messageId,deliveryCount:1});
function reset(){sends=[];requests=[];pending=[];accepted=new Set();scheduled=[];exported=[];failTopic='';failAck=false;ackReply=true;malformed=false;}
async function semanticCleanupCannotFailTheSweep(){
 const sweep=async()=>{reset();const response=await call();assert.equal(response.status,200);assert.equal(scheduled.length,1);return response.json();};
 assert.equal((await sweep()).semanticRecovered,2);
 reconcile=async()=>{throw Error('semantic outage')};
 assert.equal((await sweep()).semanticRecovered,0,'a failed cleanup is contained');
 const realSetTimeout=global.setTimeout;
 global.setTimeout=(fn,ms)=>realSetTimeout(fn,ms===30000?0:ms);
 try{
  reconcile=()=>new Promise(()=>{});
  assert.equal((await sweep()).semanticRecovered,0,'a hung cleanup is cut off by the time budget');
 }finally{global.setTimeout=realSetTimeout;reconcile=semanticOk;}
 reset();failTopic='bankverto-export-schedules';const before=reconcileCalls;
 assert.equal((await call()).status,503);assert.equal(reconcileCalls,before,'cleanup runs only after the sweep is queued');
}
(async()=>{
 assert.equal((await call('invalid')).status,401);assert.equal(sends.length,0);assert.equal(requests.length,0);assert.equal(reconcileCalls,0);
 assert.equal((await call()).status,200);assert.equal((await call()).status,200);
 assert.equal(scheduled.length,1,'duplicate cron is deduplicated before sweeping');
 assert.match(sends[0].options.idempotencyKey,/^export-sweep:root:\d{4}-\d{2}-\d{2}$/);
 assert.equal(requests.length,0,'cron performs no growing database loop');
 pending=[id(1),'skip',...Array.from({length:8},(_,n)=>id(n+2))];
 let deliveries=0;
 while(scheduled.length){assert(deliveries<20,'sweep must converge');await consume(scheduled.shift(),'delivery-'+deliveries++);}
 assert.equal(exported.length,9,'more than three due schedules drain in this sweep');
 assert.equal(pending.length,0);assert.equal(deliveries,11,'nine exports, skipped schedule and final idle');
 assert(exported.every((value,index)=>value===id(index+1)));
 assert(sends.filter(x=>x.topic==='bankverto-exports').every(x=>x.options.idempotencyKey==='export:'+x.body.exportId));
 reset();pending=[id(1)];failTopic='bankverto-exports';
 await assert.rejects(()=>consume(),/queue outage/);assert.deepEqual(requests,[{procedure:'claim_due_export_schedule',args:undefined}],'failed enqueue is not acknowledged');
 assert.equal(pending.length,1);failTopic='';await consume();assert.equal(exported.length,1);assert.equal(pending.length,0);
 reset();pending=[id(1)];failAck=true;
 await assert.rejects(()=>consume(),/schedule_database_unavailable/);assert.equal(scheduled.length,0,'failed ack does not advance sweep');
 failAck=false;await consume();assert.equal(exported.length,1,'same snapshot ID is not exported twice on retry');
 reset();pending=[id(1),id(2)];failTopic='bankverto-export-schedules';
 await assert.rejects(()=>consume(),/queue outage/);assert.equal(pending.length,1);
 failTopic='';await consume();assert.equal(pending.length,0);assert.deepEqual(exported,[id(1),id(2)],'lost continuation retries without losing next schedule');
 reset();pending=[id(1)];ackReply=false;await consume();assert.equal(scheduled.length,1,'idempotent ack response continues');
 reset();await consume();assert.equal(sends.length,0,'idle stops continuation');
 await assert.rejects(()=>consume({version:1,exportId:id(1)}),/invalid_export_sweep_message/);
 assert.equal(requests.length,1,'invalid message cannot call backend');
 malformed=true;await assert.rejects(()=>consume(),/invalid_schedule_claim/);assert.equal(sends.length,0);
 assert.deepEqual(retry(Error('temporary'),{deliveryCount:2}),{afterSeconds:60});
 assert.deepEqual(retry(Error('temporary'),{deliveryCount:8}),{acknowledge:true});
 assert.deepEqual(retry(Error('invalid_export_sweep_message'),{deliveryCount:1}),{acknowledge:true});
 await semanticCleanupCannotFailTheSweep();
 reset();delete process.env.CRON_SECRET;assert.equal((await call()).status,503);assert.equal(sends.length,0);
 console.log('PASS schedule sweep drains >3 jobs, cron auth/dedupe, bounded deliveries, send/ack/continuation failures and retries');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 if(oldSecret===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=oldSecret;
});
