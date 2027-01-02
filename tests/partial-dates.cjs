const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
function compile(file,overrides={}){const mod=new Module(file,module);mod.paths=module.paths;const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return mod.exports}
const documentId='11111111-1111-4111-8111-111111111111';
const workspaceId='22222222-2222-4222-8222-222222222222';
let actor=true,actorId=documentId,uploadedBy=documentId,canManage=true,manageError=null,canAccessDoc=false,accessError=null,adminWrites=0,calls=[];
const adminClient={from:()=>({update:()=>({eq:async()=>{adminWrites++;return {error:null}}})})};
const client={
 auth:{getUser:async()=>({data:{user:actor?{id:actorId}:null}})},
 rpc:async(name,args)=>{
  if(name==='can_manage_financial_workspace')return {data:canManage,error:manageError};
  if(name==='can_access_ca_document')return {data:canAccessDoc,error:accessError};
  calls.push({name,args});return {data:true};
 },
 from:(table)=>({
  select:()=>({
   eq:()=>({
    maybeSingle:async()=>table==='documents'
     ?{data:{id:documentId,workspace_id:workspaceId,uploaded_by:uploadedBy},error:null}
     :{data:{document_id:documentId,draft:{rows:[{amount:'1.00',direction:'debit',currency:'INR',running_balance:'99.00',description:'SYNTHETIC',merchant_raw:'PRIVATE UNUSED FIELD'}],missing_positions:[1]},manual_dates:{}},error:null}
   })
  })
 })
};
const route=compile('app/api/partial-dates/route.ts',{
 '@/lib/supabase/server':{createClient:async()=>client},
 '@/lib/supabase/service-admin':{createServiceAdmin:()=>adminClient},
 'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status||200,headers:init.headers})}}
});
const req=body=>new Request('https://synthetic.invalid/api/partial-dates',{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
(async()=>{
 actor=false;assert.equal((await route.POST(req({documentId,action:'read'}))).status,401);actor=true;
 for(const patch of [{position:0},{position:1.5},{date:'10/10/2026'},{reason:'short'},{documentId:'invalid'}]){assert.equal((await route.POST(req({documentId,action:'complete',position:1,date:'2026-10-10',reason:'Read from synthetic original',...patch}))).status,400);assert.equal(calls.length,0)}
 const read=await route.POST(req({documentId,action:'read'}));assert(read.headers['Cache-Control'].includes('no-store'));assert.equal(read.body.missing[0].date,'');assert.equal(read.body.missing[0].amount,'1.00');assert(!JSON.stringify(read.body).includes('PRIVATE UNUSED FIELD'));
 // Read-only / unauthorized member must be denied BEFORE any service-role write.
 canManage=false;canAccessDoc=false;actorId='33333333-3333-4333-8333-333333333333';
 const denied=await route.POST(req({documentId,action:'dismiss',position:1}));
 assert.equal(denied.status,403);assert.equal(adminWrites,0);
 // Null uploaded_by must never match actor.
 uploadedBy=null;canAccessDoc=true;
 const nullOwner=await route.POST(req({documentId,action:'dismiss',position:1}));
 assert.equal(nullOwner.status,403);assert.equal(adminWrites,0);
 // RPC errors must fail closed (503) BEFORE any service-role write.
 uploadedBy=documentId;actorId=documentId;manageError={code:'08006'};
 const manageErrRes=await route.POST(req({documentId,action:'dismiss',position:1}));
 assert.equal(manageErrRes.status,503);assert.equal(adminWrites,0);
 manageError=null;canManage=false;accessError={code:'08006'};
 const accessErrRes=await route.POST(req({documentId,action:'dismiss',position:1}));
 assert.equal(accessErrRes.status,503);assert.equal(adminWrites,0);
 accessError=null;
 // Authorized CA uploader/editor can dismiss.
 canAccessDoc=true;
 const caEditor=await route.POST(req({documentId,action:'dismiss',position:1}));
 assert.equal(caEditor.status,200);assert.equal(adminWrites,1);
 // Authorized workspace manager / personal owner can dismiss.
 canManage=true;canAccessDoc=false;
 const dismissed=await route.POST(req({documentId,action:'dismiss',position:1}));
 assert.equal(dismissed.status,200);assert.equal(adminWrites,2);
 const saved=await route.POST(req({documentId,action:'complete',position:1,date:'2026-10-10',reason:'Read from synthetic original',amount:'999.00'}));assert.equal(saved.status,200);assert.deepEqual(Object.keys(calls[0].args).sort(),['p_date','p_document','p_position','p_reason']);
 const Component=compile('app/components/PartialDateCompletion.tsx',{'next/navigation':{useRouter:()=>({refresh(){}})}}).default;
 const html=renderToStaticMarkup(React.createElement(Component,{documentId,jobId:documentId}));assert.match(html,/Nothing can be exported/);assert.match(html,/required enrichment finishes/);assert.match(html,/Amounts, directions and balances cannot be changed here/);
 console.log('PASS authenticated private draft route, fail-closed dismiss role/RPC checks, date/reason validation, no financial mutations and export/enrichment explanation');
})().catch(error=>{console.error(error.message);process.exitCode=1});
