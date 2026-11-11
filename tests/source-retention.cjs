// These fixtures exercise the legacy bridge with stubbed requests.
for (const key of ['URL', 'MODAL_KEY', 'MODAL_SECRET', 'SHARED_SECRET']) {
 delete process.env['BANKVERTO_SERVICES_' + key];
}
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const bridge=new Module('billing-readiness',module);
bridge._compile(ts.transpileModule(fs.readFileSync('lib/billing-readiness.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText,'billing-readiness');

function load(file,client){
 const m=new Module(file,module);m.filename=file;m.paths=module.paths;
 const native=m.require.bind(m);
 m.require=name=>name==='@/lib/billing-readiness'?bridge.exports:
 name==='@/lib/transactional-mail'?{scheduleTransactionalMail:()=>{}}:
 name==='@/lib/supabase/server'?{createClient:async()=>client}:
  name==='@/lib/delete-statement'?{deleteStatement:async()=>({ok:true})}:
  name==='@/lib/transaction-filters'?{validCalendarDate:()=>true}:native(name);
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
 return m.exports;
}
function client(user,document){
 const s={auth:{getUser:async()=>({data:{user}})},
  storage:{from:()=>{throw Error('completed sources must never reach storage')}}};
 s.from=()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:document})});
 return s;
}
(async()=>{
 const params={params:Promise.resolve({id:'11111111-1111-4111-8111-111111111111'})};
 for(const file of ['app/api/documents/[id]/route.ts','app/api/documents/[id]/source/route.ts','app/api/documents/[id]/source-crop/route.ts']){
  const request=new Request('https://bankverto.test/api/documents/x?transactionId=synthetic');
  assert.equal((await load(file,client(null,null)).GET(request,params)).status,401);
  assert.equal((await load(file,client({id:'owner'},null)).GET(request,params)).status,404);
  const response=await load(file,client({id:'owner'},{id:'doc',status:'completed'})).GET(request,params);
  assert.equal(response.status,410,file+' disables deleted originals before storage access');
  assert.equal((await response.json()).code,'source_removed');
 }
 const download='app/api/export/jobs/[id]/download/route.ts';
 const exportRequest=new Request('https://bankverto.test/api/export/jobs/x/download');
 assert.equal((await load(download,client(null,null)).GET(exportRequest,params)).status,401);
 for(const storage_path of [null,'private/expired-export.json']){
  const expired={id:'export',status:'completed',storage_path,format:'json',expires_at:'2000-01-01T00:00:00Z'};
  assert.equal((await load(download,client({id:'owner'},expired)).GET(exportRequest,params)).status,410,
   'expired generated exports remain expired after their file reference is cleared');
 }
 const pending={id:'export',status:'processing',storage_path:null,format:'json',expires_at:'2999-01-01T00:00:00Z'};
 assert.equal((await load(download,client({id:'owner'},pending)).GET(exportRequest,params)).status,409);
 const cron=load('app/api/cron/source-cleanup/route.ts',{});
 const prior={secret:process.env.CRON_SECRET,url:process.env.BANKVERTO_SERVICES_URL,bridge:process.env.BANKVERTO_SERVICES_SHARED_SECRET,fetch:global.fetch};
 try{
  process.env.CRON_SECRET='synthetic-secret-32-characters-only';
  process.env.BANKVERTO_SERVICES_MODAL_KEY='synthetic-key';
  process.env.BANKVERTO_SERVICES_MODAL_SECRET='synthetic-secret';
  process.env.BANKVERTO_SERVICES_URL='https://processing-fixture.modal.run/';
  process.env.BANKVERTO_SERVICES_SHARED_SECRET='synthetic-bridge-secret';
  let called=0;
  global.fetch=async(url,options)=>{called++;assert.equal(url,'https://processing-fixture.modal.run/v1/internal/source-cleanup');assert.equal(options.headers.Authorization,'Bearer synthetic-bridge-secret');return Response.json({removed:1})};
  assert.equal((await cron.GET(new Request('https://bankverto.test/api/cron/source-cleanup'))).status,401);
  assert.equal(called,0);
  const request=()=>new Request('https://bankverto.test/api/cron/source-cleanup',{headers:{authorization:'Bearer '+process.env.CRON_SECRET}});
  let response=await cron.GET(request());assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true,removed:1,expiredExportsRemoved:0,formatSupportRemoved:0,failed:0,queueErrors:0,recoveryExpired:0});
  global.fetch=async()=>Response.json({removed:0,expiredExportsRemoved:3});
  response=await cron.GET(request());assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true,removed:0,expiredExportsRemoved:3,formatSupportRemoved:0,failed:0,queueErrors:0,recoveryExpired:0});
  global.fetch=async()=>Response.json({removed:0,formatSupportRemoved:2});
  response=await cron.GET(request());assert.deepEqual(await response.json(),{ok:true,removed:0,expiredExportsRemoved:0,formatSupportRemoved:2,failed:0,queueErrors:0,recoveryExpired:0});
  global.fetch=async()=>Response.json({removed:0,formatSupportRemoved:201});
  assert.equal((await cron.GET(request())).status,503);
  global.fetch=async()=>Response.json({removed:45,failed:1,queueErrors:0,recoveryExpired:12,cleanupHealth:{pending_count:1,oldest_pending_age_seconds:90000,retry_pending_count:1,backlog_alert:true,private_path:'must-not-reflect'}});
  response=await cron.GET(request());const partial=await response.json();
  assert.equal(response.status,200);assert.equal(partial.ok,false);assert.equal(partial.removed,45);
  assert.equal(partial.cleanupHealth.backlog_alert,true);assert(!JSON.stringify(partial).includes('must-not-reflect'));
  global.fetch=async()=>Response.json({removed:0,expiredExportsRemoved:201});
  assert.equal((await cron.GET(request())).status,503);
  global.fetch=async()=>{throw Error('synthetic outage')};
  assert.equal((await cron.GET(request())).status,503);
 }finally{
  for(const [key,value] of Object.entries({CRON_SECRET:prior.secret,BANKVERTO_SERVICES_URL:prior.url,BANKVERTO_SERVICES_SHARED_SECRET:prior.bridge})){
   if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
  global.fetch=prior.fetch;
 }
 console.log('PASS source/export retention, 410 after physical cleanup, no expired storage access, and authenticated cleanup cron retry');
})().catch(error=>{console.error(error);process.exitCode=1});
