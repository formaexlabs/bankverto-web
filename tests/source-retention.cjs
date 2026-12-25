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
 name==='@/lib/billing/superseded-subscriptions'?{drainProviderCancellations:async()=>{}}:
 name==='@/lib/supabase/service-admin'?{serviceAdminConfigured:()=>true,createServiceAdmin:()=>client}:
 name==='@/lib/supabase/server'?{createClient:async()=>client}:
  name==='@/lib/delete-statement'?{deleteStatement:async()=>({ok:true})}:
  name==='@/lib/transaction-filters'?{validCalendarDate:()=>true}:native(name);
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
 return m.exports;
}
function client(user,document,workspaceOwnerId=user?.id){
 const s={auth:{getUser:async()=>({data:{user}})},
  storage:{from:()=>{throw Error('completed sources must never reach storage')}}};
 s.from=table=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:table==='workspaces'?(document?{workspace_type:'personal',owner_id:workspaceOwnerId}:null):document})});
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
 assert.equal((await load('app/api/documents/[id]/source/route.ts',client({id:'other'},{id:'doc',status:'completed'},'owner')).GET(new Request('https://bankverto.test/api/documents/x'),params)).status,403,'non-owner cannot probe source status');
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
 const deleted=[],receipts=[],retries=[],reads=[];
 const doc='11111111-1111-4111-8111-111111111111', exportId='22222222-2222-4222-8222-222222222222';
 const statement='test/source.pdf', orphan='test/orphan.pdf', support='test/support.pdf', bad='test/outage.pdf';
 const output=doc+'/'+exportId+'/bankverto-export.csv';
 const cleanupTargets={
  pending_statement_source_cleanup:[{document_id:doc,storage_path:statement},{document_id:doc,storage_path:bad}],
  pending_orphan_statement_sources:[{storage_path:orphan}],
  pending_format_support_cleanup:[{id:doc,storage_path:support}],
  pending_expired_export_cleanup:[
   {id:exportId,workspace_id:doc,format:'csv',status:'completed',expires_at:'2000-01-01T00:00:00Z',storage_path:output},
   {id:exportId,workspace_id:doc,format:'csv',status:'completed',expires_at:'2000-01-01T00:00:00Z',storage_path:'test/wrong-export.csv'},
  ],
 };
 const db={
  rpc(name,args){
   reads.push(name);
   if(name==='expire_processing_recovery')return {abortSignal:async()=>({data:12})};
   if(name==='source_cleanup_health')return Promise.resolve({data:{pending_count:1,oldest_pending_age_seconds:90000,
    retry_pending_count:1,backlog_alert:true,private_path:'must-not-reflect'}});
   if(name.startsWith('pending_'))return Promise.resolve({data:cleanupTargets[name]});
   if(name==='record_source_cleanup_failure'){retries.push(args);return Promise.resolve({data:true});}
   assert(name.startsWith('complete_'));receipts.push({name,args});return Promise.resolve({data:true});
  },
  storage:{from:bucket=>({remove:async paths=>{
   if(paths[0]===bad)return {error:new Error('fixture failure')};
   deleted.push({bucket,path:paths[0]});
   return {error:null};
  }})},
 };
 const cron=load('app/api/cron/source-cleanup/route.ts',db);
 const prior=process.env.CRON_SECRET;
 try{
  process.env.CRON_SECRET='synthetic-secret-32-characters-only';
  const request=new Request('https://bankverto.test/api/cron/source-cleanup');
  assert.equal((await cron.GET(request)).status,401);
  assert.equal(reads.length,0);
  const response=await cron.GET(new Request(request,{headers:{authorization:'Bearer '+process.env.CRON_SECRET}}));
  assert.equal(response.status,200);
  const report=await response.json();
  assert.deepEqual(report,{ok:false,removed:2,expiredExportsRemoved:1,formatSupportRemoved:1,failed:2,queueErrors:0,recoveryExpired:12,
   cleanupHealth:{pending_count:1,oldest_pending_age_seconds:90000,retry_pending_count:1,backlog_alert:true}});
  assert.deepEqual(deleted,[
   {bucket:'bank-statements',path:statement},{bucket:'bank-statements',path:orphan},
   {bucket:'bankverto-exports',path:output},{bucket:'format-support',path:support},
  ]);
  assert.equal(receipts.length,4);
  assert.deepEqual(retries.map(({p_error_code})=>p_error_code),['storage_delete_failed','invalid_cleanup_target']);
 }finally{
  if(prior===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=prior;
 }
 console.log('PASS source/export retention, 410 after physical cleanup, no expired storage access, and authenticated cleanup cron retry');
})().catch(error=>{console.error(error);process.exitCode=1});
