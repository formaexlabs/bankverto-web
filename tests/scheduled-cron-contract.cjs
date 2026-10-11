const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const path='app/api/cron/exports/route.ts';
const sends=[],requests=[];
let failSend=false,failAck=false;
const queue={send:async(topic,body,options)=>{
 sends.push({topic,body,options});
 if(failSend)throw Error('simulated queue outage');
}};
const mod=new Module(path,module);mod.filename=path;mod.paths=module.paths;
const native=mod.require.bind(mod);
mod.require=name=>name==='@vercel/queue'?queue:native(name);
mod._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText,path);
const {GET}=mod.exports;
const oldSecret=process.env.CRON_SECRET,oldBackend=process.env.PROCESSING_API_URL,oldBridge=process.env.PROCESSING_SHARED_SECRET;
const oldFetch=global.fetch;
process.env.CRON_SECRET='a-secret-of-at-least-32-characters';
process.env.PROCESSING_API_URL='https://processing.test';
process.env.PROCESSING_SHARED_SECRET='internal-only-token';
const exportId='11111111-1111-4111-8111-111111111111';
let claimCount=0;
global.fetch=async(url,options)=>{
 requests.push({url,options});
 assert.equal(url,'https://processing.test/v1/internal/export-schedules');
 assert.equal(options.headers.Authorization,'Bearer internal-only-token');
 const body=JSON.parse(options.body);
 if(body.operation==='ack'){
  if(failAck)return Response.json({error:'temporary failure'},{status:503});
  assert.equal(body.export_id,exportId);
  return Response.json({status:'acknowledged'});
 }
 claimCount++;
 return Response.json(claimCount===1?{status:'ready',exportId}:{status:'idle'});
};
const call=(secret='a-secret-of-at-least-32-characters')=>GET(new Request('https://bankverto.test/api/cron/exports',{
 headers:{Authorization:'Bearer '+secret}
}));
(async()=>{
 assert.equal((await call('invalid')).status,401);
 assert.equal(requests.length,0,'auth precedes all backend calls');
 let result=await call();
 assert.equal(result.status,200);
 assert.equal((await result.json()).dispatched,1);
 assert.equal(sends.length,1);
 assert.equal(sends[0].topic,'bankverto-exports');
 assert.equal(sends[0].options.idempotencyKey,'export:'+exportId);
 assert.equal(requests.length,3,'one claim, one ack, final idle');
 requests.length=0;sends.length=0;claimCount=0;failSend=true;
 result=await call();
 assert.equal(result.status,503);
 assert.equal(requests.length,1,'failed enqueue is NOT acknowledged');
 requests.length=0;sends.length=0;claimCount=0;failSend=false;failAck=true;
 result=await call();
 assert.equal(result.status,503);
 assert.equal(requests.length,2,'ack only follows successful enqueue');
 requests.length=0;sends.length=0;claimCount=0;failAck=false;
 delete process.env.CRON_SECRET;
 assert.equal((await call()).status,503,'missing CRON_SECRET fails closed');
 assert.equal(requests.length,0);
 console.log('PASS cron auth, stable queue ID, ack order, failed send/ack retry contract');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 global.fetch=oldFetch;
 for(const [k,v] of [['CRON_SECRET',oldSecret],['PROCESSING_API_URL',oldBackend],['PROCESSING_SHARED_SECRET',oldBridge]]){
 if(v===undefined)delete process.env[k];else process.env[k]=v;
 }
});
