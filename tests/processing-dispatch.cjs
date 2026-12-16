const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const repoRoot=path.resolve(__dirname,'..');
const compiledCache=new Map();
function resolveTsModule(specifier,fromFile){
 const base=specifier.startsWith('@/')
  ?path.resolve(repoRoot,specifier.slice(2))
  :(specifier.startsWith('./')||specifier.startsWith('../'))
   ?path.resolve(path.dirname(path.resolve(repoRoot,fromFile)),specifier)
   :null;
 if(!base)return null;
 for(const candidate of [base,base+'.ts',base+'.tsx',base+'.mjs',base+'.js',base+'.json',path.join(base,'index.ts'),path.join(base,'index.tsx'),path.join(base,'index.js')]){
  if(fs.existsSync(candidate)&&fs.statSync(candidate).isFile())return candidate;
 }
 return null;
}
function compile(file,overrides={}){
 const absFile=path.resolve(repoRoot,file);
 const m=new Module(absFile,module);m.filename=absFile;m.paths=Module._nodeModulePaths(path.dirname(absFile));
 const orig=m.require.bind(m);
 m.require=k=>{
  if(Object.prototype.hasOwnProperty.call(overrides,k))return overrides[k];
  const resolved=resolveTsModule(k,file);
  if(resolved){
   if(resolved.endsWith('.ts')||resolved.endsWith('.tsx')){
    if(!compiledCache.has(resolved))compiledCache.set(resolved,compile(path.relative(repoRoot,resolved),overrides));
    return compiledCache.get(resolved);
   }
   return orig(resolved);
  }
  return orig(k);
 };
 m._compile(ts.transpileModule(fs.readFileSync(absFile,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
 }).outputText,absFile);
 return m.exports;
}
const gate=compile('lib/processing-priority.ts');
const response={NextResponse:{json:(body,init={})=>({body,status:init.status||200})}};
const workspace='22222222-2222-4222-8222-222222222222';
const jobId='11111111-1111-4111-8111-111111111111';
let user={id:'owner'},priority=false,queries=[],sent=[],personalOwner=true,caRole=null,ownsDocument=false,recoveryExpiry=null,recoveryExpired=null;
let jobStatus='queued',attempts=0,errorCode=null;
let sourceMime='application/x-ofx',gridConsent=false,visionConsent=false,consentFails=false,preparedInput;
let tokenError=null;let interpretationVersion=1;let sourceConfirmationVersion=1;
const db={
 auth:{getUser:async()=>({data:{user}})},
 rpc:async(name,args)=>{
  queries.push(['rpc',name,args]);
  if(name==='get_user_ca_workspaces')return {data:caRole?[{workspace_id:workspace,role:caRole}]:[]};
  if(name==='consume_api_quota')return {data:true};
  if(name==='prepare_processing_dispatch'&&tokenError)return {data:null,error:tokenError};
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
   maybeSingle:async()=>({data:table==='documents'&&(ownsDocument||!caRole)?{id:jobId,mime_type:sourceMime,uploaded_by:'original-uploader'}:table==='workspaces'&&personalOwner&&
    predicates.some(([k,v])=>k==='id'&&v===workspace)&&
    predicates.some(([k,v])=>k==='owner_id'&&v==='owner')?{id:workspace}:null,error:null}),
  };return q;
 }
};
const route=compile('app/api/process/route.ts',{
 '@/lib/statement-languages':compile('lib/statement-languages.ts'),
 '@/lib/request-body':compile('lib/request-body.ts'),
 '@/lib/statement-currencies':compile('lib/statement-currencies.ts',{'../processing/native/statement_parser/native/iso4217_minor_units.json':{default:require('../processing/native/statement_parser/native/iso4217_minor_units.json')}}),
 'next/server':response,
 '@/lib/supabase/server':{createClient:async()=>db},
 '@/lib/processing-errors':compile('lib/processing-errors.ts'),
 '@/lib/processing-readiness':{processingReadiness:async()=>({ready:true,statementInterpretationVersion:interpretationVersion,sourceConfirmationVersion})},
 '@/lib/processing-priority':gate,
 '@/lib/statement-processing-formats':compile('lib/statement-processing-formats.ts'),
 '@/lib/supabase/service-admin':{createServiceAdmin:()=>({})},
 '@/lib/processing/vision-consent':{hasStatementGridConsent:async()=>gridConsent,hasStatementVisionConsent:async(_db,documentId,uploaderId)=>{
  assert.equal(documentId,jobId);
  assert.equal(uploaderId,'original-uploader');
  if(consentFails)throw Error('fixture outage');
  return visionConsent;
 }},
 '@/lib/processing/retry-input':{prepareCloudflarePdfRetry:async(_job,_token,password)=>{
  preparedInput=password;return true;
 }},
 '@/lib/processing/statement-job':{runCloudflarePdfJob:async()=>{throw Error('dispatch route must not process inline')}},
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
 const oversized=req({jobId,extra:'x'.repeat(4096)});
 assert.equal(oversized.headers.get('content-length'),null);
 assert.equal((await route.POST(oversized)).status,413);
 assert.equal(queries.length,0,'oversized requests never load or dispatch a job');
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
 assert.equal(sent[0].topic,'bankverto-native-statements','client supplied priority is ignored');
 assert.equal(sent[0].message.jobId,jobId);
 assert(sent[0].options.idempotencyKey.includes(jobId));
 assert(!sent[0].options.idempotencyKey.includes('abcdefgh12345678'),'queue metadata must not expose dispatch tokens');
 priority=true;queries=[];sent=[];
 assert.equal((await route.POST(req({jobId}))).status,200);
 assert.equal(sent[0].topic,'bankverto-native-statements-priority');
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
 jobStatus='failed';attempts=5;errorCode='ambiguous_date_locale';sent=[];
 assert.equal((await route.POST(req({jobId}))).status,409,'retry budget requires the missing confirmation');
 assert.equal((await route.POST(req({jobId,statement_locale:'pl',decimal_separator:','}))).status,200);
 assert.deepEqual(JSON.parse(preparedInput.slice('native-options:'.length)),{decimal_mark:',',interpretation:{statement_locale:'pl'}});
 assert.deepEqual(Object.keys(sent[0].message).sort(),['dispatchToken','jobId']);
 sourceMime='text/csv';jobStatus='queued';attempts=0;errorCode=null;sent=[];
 assert.equal((await route.POST(req({jobId}))).body.code,'processing_notice_required');
 assert.equal(sent.length,0);
 gridConsent=true;
 assert.equal((await route.POST(req({jobId}))).status,200);
 assert.equal(sent[0].topic,'bankverto-native-statements-priority');
 assert.equal((await route.POST(req({jobId,decimal_separator:','}))).status,422);
 sourceMime='application/pdf';sent=[];
 assert.equal((await route.POST(req({jobId}))).body.code,'processing_notice_required');
 assert.equal(sent.length,0);
 visionConsent=true;
 assert.equal((await route.POST(req({jobId}))).status,200);
 caRole='user';ownsDocument=true;jobStatus='awaiting_input';sent=[];
 delete process.env.BANKVERTO_PROCESSING_INPUT_KEY;
 assert.equal((await route.POST(req({jobId,password:'synthetic-password'}))).body.code,'processing_password_setup_pending');
 assert.equal(sent.length,0);
 process.env.BANKVERTO_PROCESSING_INPUT_KEY='a'.repeat(64);
 assert.equal((await route.POST(req({jobId,password:'synthetic-password'}))).status,200);
 assert.equal(preparedInput,'synthetic-password');
 assert.deepEqual(Object.keys(sent[0].message).sort(),['dispatchToken','jobId']);
 consentFails=true;sent=[];queries=[];
 assert.equal((await route.POST(req({jobId,password:'synthetic-password'}))).status,503);
 assert.equal(sent.length,0);
 assert(!queries.some(([kind,name])=>kind==='rpc'&&name==='prepare_processing_dispatch'));
 consentFails=false;caRole=null;jobStatus='queued';
 for(const [code,status,retryable] of [['P0002',409,false],['42501',403,false],['',503,true],['PGRST202',503,false]]){
  tokenError={code};sent=[];
  const refused=await route.POST(req({jobId}));
  assert.equal(refused.status,status,'token error '+code);assert.equal(refused.body.retryable,retryable);assert.equal(sent.length,0);
 }
 tokenError=null;jobStatus='processing';sent=[];queries=[];
 const stale=await route.POST(req({jobId}));assert.equal(stale.status,503,'an unusable service client cannot release an expired lease');
 assert.equal(sent.length,0);
 console.log('PASS processing auth, ownership, dispatch, validated interpretation forwarding and bounded confirmation recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
