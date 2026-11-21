const assert=require('node:assert/strict');
process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING='false';
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
function compile(file,overrides={}){
 const m=new Module(file,module);m.filename=file;m.paths=module.paths;
 const orig=m.require.bind(m);m.require=k=>overrides[k]||orig(k);
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
 }).outputText,file);
 return m.exports;
}
const gate=compile('lib/processing-priority.ts');
const response={NextResponse:{json:(body,init={})=>({body,status:init.status||200})}};
const workspace='22222222-2222-4222-8222-222222222222';
const jobId='11111111-1111-4111-8111-111111111111';
let user={id:'owner'},priority=false,queries=[],sent=[],personalOwner=true,caRole=null,ownsDocument=false,recoveryExpiry=null,recoveryExpired=null;
let jobStatus='queued',attempts=0,errorCode=null;
let visualSource=false,visionConsent=false,consentFails=false,preparedInput;
let interpretationVersion=1;let sourceConfirmationVersion=1;
const db={
 auth:{getUser:async()=>({data:{user}})},
 rpc:async(name,args)=>{
  queries.push(['rpc',name,args]);
  if(name==='get_user_ca_workspaces')return {data:caRole?[{workspace_id:workspace,role:caRole}]:[]};
  if(name==='consume_api_quota')return {data:true};
  if(name==='prepare_processing_dispatch')return {data:'abcdefgh12345678QWERTY'};
  if(name==='has_plan_feature')return {data:priority,error:null};
  throw Error('unexpected RPC '+name);
 },
 from(table){
  const predicates=[];queries.push(['from',table,predicates]);
  const q={
   select:()=>q,eq:(k,v)=>{predicates.push([k,v]);return q},
   single:async()=>({data:table==='processing_jobs'?{
    id:jobId,document_id:jobId,status:jobStatus,workspace_id:workspace,
    attempts,error_code:errorCode,updated_at:'2026-10-10T18:00:00Z',recovery_expires_at:recoveryExpiry,recovery_expired_at:recoveryExpired
   }:null,error:null}),
   maybeSingle:async()=>({data:table==='documents'&&(ownsDocument||visualSource)?{id:jobId,mime_type:'application/pdf',uploaded_by:'original-uploader'}:table==='workspaces'&&personalOwner&&
    predicates.some(([k,v])=>k==='id'&&v===workspace)&&
    predicates.some(([k,v])=>k==='owner_id'&&v==='owner')?{id:workspace}:null,error:null}),
  };return q;
 }
};
const route=compile('app/api/process/route.ts',{
 '@/lib/statement-languages':compile('lib/statement-languages.ts'),
 '@/lib/statement-currencies':compile('lib/statement-currencies.ts'),
 'next/server':response,
 '@/lib/supabase/server':{createClient:async()=>db},
 '@/lib/processing-errors':compile('lib/processing-errors.ts'),
 '@/lib/processing-readiness':{processingReadiness:async()=>({ready:true,statementInterpretationVersion:interpretationVersion,sourceConfirmationVersion})},
 '@/lib/processing-priority':gate,
 '@/lib/billing-readiness':{serviceBridgeConfiguration:()=>({base:'https://fixture.modal.run',headers:{'Modal-Key':'synthetic'}})},
 '@/lib/supabase/service-admin':{createServiceAdmin:()=>({})},
 '@/lib/processing-vision-consent':{hasGemmaVisionConsent:async(_db,documentId,uploaderId)=>{
  assert.equal(documentId,jobId);
  assert.equal(uploaderId,'original-uploader');
  if(consentFails)throw Error('fixture outage');
  return visionConsent;
 }},
 '@/lib/processing-cloudflare-password':{prepareCloudflarePdfRetry:async(_job,_token,password)=>{
  preparedInput=password;return true;
 }},
 '@vercel/queue':{send:async(topic,message,options)=>{sent.push({topic,message,options})}},
});
const req=body=>new Request('https://example.test/api/process',{
 method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
});
(async()=>{
 user=null;queries=[];assert.equal((await route.POST(req({jobId}))).status,401);assert.equal(queries.length,0);
 user={id:'owner'};queries=[];
 assert.equal((await route.POST(req({jobId:'not-a-job'}))).status,400);
 assert.equal(queries.length,0,'invalid references never perform database writes or reads');
 personalOwner=false;queries=[];
 assert.equal((await route.POST(req({jobId}))).status,404);
 assert(!queries.some(([kind,name])=>kind==='rpc'&&name==='prepare_processing_dispatch'));
 personalOwner=true;caRole='user';ownsDocument=false;queries=[];sent=[];
 assert.equal((await route.POST(req({jobId}))).status,403,'CA members cannot retry other uploaders documents');
 assert(!queries.some(([kind,name])=>kind==='rpc'&&name==='prepare_processing_dispatch'));
 caRole='user';ownsDocument=true;queries=[];sent=[];
 assert.equal((await route.POST(req({jobId}))).status,200,'CA members can resume their own uploaded statements');
 assert(queries.some(([kind,name])=>kind==='rpc'&&name==='prepare_processing_dispatch'));
 caRole=null;ownsDocument=false;
 personalOwner=true;priority=false;queries=[];sent=[];
 assert.equal((await route.POST(req({jobId,priority:'priority',topic:'bankverto-ocr-standalone-priority'}))).status,200);
 assert.equal(sent[0].topic,'bankverto-ocr-standalone','client supplied priority is ignored');
 assert.equal(sent[0].message.jobId,jobId);
 assert(sent[0].options.idempotencyKey.includes(jobId));
 assert(!sent[0].options.idempotencyKey.includes('abcdefgh12345678'),'queue metadata must not expose dispatch tokens');
 priority=true;queries=[];sent=[];
 assert.equal((await route.POST(req({jobId}))).status,200);
 assert.equal(sent[0].topic,'bankverto-ocr-standalone-priority');
 assert(queries.some(([kind,name,args])=>kind==='rpc'&&name==='has_plan_feature'&&args.p_workspace_id===workspace));
 for(const expiry of ['2000-01-01T00:00:00Z',null]){
  recoveryExpiry=expiry;recoveryExpired=expiry?null:'2000-01-01T00:00:00Z';queries=[];sent=[];
  const expired=await route.POST(req({jobId}));assert.equal(expired.status,409);assert.equal(expired.body.code,'recovery_window_expired');
  assert(!queries.some(([kind,name])=>kind==='rpc'&&['consume_api_quota','prepare_processing_dispatch'].includes(name)));
  assert.equal(sent.length,0,'expired recovery never publishes to the queue');
 }
 recoveryExpiry=null;recoveryExpired=null;
 for(const fields of [{statement_locale:'../../secret'},{decimal_separator:';'},{amount_convention:'guess'},{statement_date_order:'guess'},{statement_currency:'XXX'},{statement_currency:'usd'}]){
  queries=[];sent=[];
  assert.equal((await route.POST(req({jobId,...fields}))).status,400);
  assert.equal(queries.length,0);assert.equal(sent.length,0);
 }
 const originalFetch=global.fetch;let submitted;
 global.fetch=async(url,options)=>{submitted=JSON.parse(options.body);return Response.json({status:'queued',job_id:jobId})};
 try{
  jobStatus='failed';attempts=5;errorCode='ambiguous_date_locale';sent=[];
  assert.equal((await route.POST(req({jobId}))).status,409,'retry budget requires the missing confirmation');
  for(const fields of [{statement_locale:'pl'},{amount_convention:'positive_debit'},{statement_currency:'USD'}]){
   queries=[];sent=[];
   errorCode=fields.statement_currency?'local_currency_review_required':fields.amount_convention?'amount_direction_requires_review':'ambiguous_date_locale';
   assert.equal((await route.POST(req({jobId,...fields}))).status,422);
   assert.equal(sent.length,0);
  }
  errorCode='ambiguous_date_order';
  assert.equal((await route.POST(req({jobId,statement_date_order:'MDY'}))).status,200);
  assert.equal(submitted.statement_date_order,'MDY');
  assert.equal(submitted.dispatch_token,'abcdefgh12345678QWERTY');
  assert.deepEqual(Object.keys(sent[0].message).sort(),['dispatchToken','jobId']);
  const previous=process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING;
  process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING='true';
  try{
   visualSource=true;jobStatus='queued';attempts=0;errorCode=null;sent=[];
   assert.equal((await route.POST(req({jobId}))).status,200);
   assert.equal(sent[0].message.processor,undefined,'previous acknowledgment keeps the existing recovery route');
   visionConsent=true;sent=[];
   assert.equal((await route.POST(req({jobId}))).status,200);
   assert.equal(sent[0].message.processor,'cloudflare-pdf');
   caRole='user';ownsDocument=true;jobStatus='awaiting_input';sent=[];
   assert.equal((await route.POST(req({jobId,password:'synthetic-password'}))).status,200);
   assert.equal(preparedInput,'synthetic-password');
   assert.equal(sent[0].message.processor,'cloudflare-pdf');
   assert.equal(sent[0].message.password,undefined);
   consentFails=true;sent=[];queries=[];
   assert.equal((await route.POST(req({jobId,password:'synthetic-password'}))).status,503);
   assert.equal(sent.length,0);
   assert(!queries.some(([kind,name])=>kind==='rpc'&&name==='prepare_processing_dispatch'));
  }finally{
   if(previous===undefined)delete process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING;
   else process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING=previous;
  }
 }finally{global.fetch=originalFetch}
 console.log('PASS processing auth, ownership, dispatch, validated interpretation forwarding and bounded confirmation recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
