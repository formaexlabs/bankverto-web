const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,overrides={}){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=name=>overrides[name]||(name.startsWith('@/lib/')?compile(name.slice(2)+'.ts',overrides):name.startsWith('.')&&fs.existsSync(path.resolve(path.dirname(file),name+'.ts'))?compile(path.resolve(path.dirname(file),name+'.ts'),overrides):original(name));
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports;
}
const policy=compile('lib/legal-policy.ts');
const {safeReturnTo}=compile('lib/navigation.ts');
assert.equal(safeReturnTo('/privacy#privacy-preferences'),'/privacy#privacy-preferences');
assert.equal(safeReturnTo('//external.example/privacy#privacy-preferences'),'/workspaces');
assert.equal(safeReturnTo('/api/legal/semantic-preference'),'/workspaces');
const billingReadiness=compile('lib/billing-readiness.ts');
const india=compile('lib/india.ts');
const response={NextResponse:{json:(body,init={})=>({body,status:init.status||200})}};
const id='00000000-0000-4000-8000-000000000001';
const workspace='00000000-0000-4000-8000-000000000002';
const request=(path,body)=>new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'india-checkout-0001'},body:JSON.stringify(body)});
(async()=>{
 let rpcCalls=[],signupCalls=[],signedIn=true,processingReady=true;
 const db={auth:{getUser:async()=>({data:{user:signedIn?{id}:null}}),signUp:async(args)=>{signupCalls.push(args);return {data:{session:null},error:null}}},rpc:async(name,args)=>{rpcCalls.push({name,args});return {data:{documentId:id,jobId:id,storagePath:'private/test',uploaded:false},error:null}}};
 const common={'next/server':response,'@/lib/supabase/server':{createClient:async()=>db},'@/lib/legal-policy':policy,'@/lib/processing-readiness':{processingReadiness:async()=>({ready:processingReady})}};
 const upload=compile('app/api/upload/route.ts',common);
 const uploadBody={documentId:id,workspaceId:workspace,filename:'test.pdf',mimeType:'application/pdf',byteSize:100,sha256:'a'.repeat(64),processingNoticeVersion:policy.PROCESSING_NOTICE_VERSION};
 for(const patch of [{},{processingAcknowledged:false},{processingAcknowledged:'true'},{processingAcknowledged:true,processingNoticeVersion:'old'}]){
  assert.equal((await upload.POST(request('/api/upload',{...uploadBody,...patch}))).status,400);
  assert.equal(rpcCalls.length,0,'invalid acknowledgement cannot claim quota or prepare a document');
 }
 processingReady=false;assert.equal((await upload.POST(request('/api/upload',{...uploadBody,processingAcknowledged:true}))).status,503);assert.equal(rpcCalls.length,0,'missing provider configuration cannot create a document or consume quota');processingReady=true;
 const prepared=await upload.POST(request('/api/upload',{...uploadBody,processingAcknowledged:true}));assert.equal(prepared.status,200);
 assert.equal(rpcCalls[0].name,'prepare_account_consented_statement_upload');assert.equal(rpcCalls[0].args.p_notice_version,policy.PROCESSING_NOTICE_VERSION);
 signedIn=false;assert.equal((await upload.POST(request('/api/upload',{...uploadBody,processingAcknowledged:true}))).status,401);assert.equal(rpcCalls.length,1);signedIn=true;
 assert.equal((await upload.POST(request('/api/upload',{...uploadBody,extra:'x'.repeat(4096)}))).status,413);
 assert.equal(rpcCalls.length,1,'oversized upload metadata does not reach the reservation RPC');
 const reserve=db.rpc;
 db.rpc=async()=>({data:null,error:{code:'PT429',message:'statement_upload_rate_limited'}});
 const burstResponse=await upload.POST(request('/api/upload',{...uploadBody,processingAcknowledged:true}));
 assert.equal(burstResponse.status,429);
 assert.equal(burstResponse.body.code,'statement_upload_rate_limited');
 db.rpc=reserve;
 const signup=compile('app/api/auth/signup/route.ts',common);
 const accepted={email:'adult@example.test',password:'test-only-strong-password',acceptTerms:true,confirmAdult:true,termsVersion:policy.TERMS_VERSION,privacyVersion:policy.PRIVACY_VERSION};
 for(const patch of [{confirmAdult:false},{acceptTerms:false},{termsVersion:'old'},{privacyVersion:'old'}]){
  assert.equal((await signup.POST(request('/api/auth/signup',{...accepted,...patch}))).status,400);assert.equal(signupCalls.length,0);
 }
 assert.equal((await signup.POST(request('/api/auth/signup',accepted))).status,200);
 assert.deepEqual(signupCalls[0].options.data,{terms_accepted:true,terms_version:policy.TERMS_VERSION,privacy_version:policy.PRIVACY_VERSION,adult_confirmed:true});
 const priorFlags=[process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION];
 try{
  process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT='1';process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION=policy.UNIFIED_SEMANTIC_NOTICE_VERSION;
  assert.equal((await signup.POST(request('/api/auth/signup',{...accepted,semanticOptIn:false}))).status,200);
  assert.deepEqual(signupCalls.at(-1).options.data,signupCalls[0].options.data,'standard processing does not grant optional AI consent');
  assert.equal((await signup.POST(request('/api/auth/signup',{...accepted,semanticOptIn:true,semanticAccountNoticeVersion:'wrong'}))).status,409);
  assert.equal((await signup.POST(request('/api/auth/signup',{...accepted,semanticOptIn:true,semanticAccountNoticeVersion:policy.ACCOUNT_SEMANTIC_NOTICE_VERSION}))).status,200);
  assert.equal(signupCalls.at(-1).options.data.semantic_enrichment_opt_in,true);
  assert.equal(signupCalls.at(-1).options.data.semantic_account_notice_version,policy.ACCOUNT_SEMANTIC_NOTICE_VERSION);
  assert.equal((await upload.POST(request('/api/upload',{...uploadBody,processingAcknowledged:true,semanticAcknowledged:true,semanticNoticeVersion:'forged'}))).status,200);
  assert.equal(rpcCalls.at(-1).args.p_notice_version,policy.PROCESSING_NOTICE_VERSION,'browser cannot select a semantic notice');
  assert.equal(rpcCalls.at(-1).args.p_semantic_available,true);
 }finally{
  for(const [i,k] of ['BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT','BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION'].entries())if(priorFlags[i]===undefined)delete process.env[k];else process.env[k]=priorFlags[i];
 }

 // Preference endpoint is authenticated, versioned, private and fails closed.
 const prefCalls=[];let prefEnabled=false,prefReadError=false;
 const prefDb={auth:db.auth,from:table=>{assert.equal(table,'account_semantic_preferences');const q={select:()=>q,eq:(key,value)=>{assert.equal(key,'user_id');assert.equal(value,id);return q},maybeSingle:async()=>({data:{enabled:prefEnabled,notice_version:policy.ACCOUNT_SEMANTIC_NOTICE_VERSION},error:prefReadError?Error('unavailable'):null})};return q},rpc:async(name,args)=>{prefCalls.push({name,args});prefEnabled=args.p_enabled;return {data:prefEnabled,error:null}}};
 const preferences=compile('app/api/legal/semantic-preference/route.ts',{...common,'@/lib/supabase/server':{createClient:async()=>prefDb}});
 const savePreference=(body)=>preferences.POST(request('/api/legal/semantic-preference',body));
 const before=[process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT,process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION];
 try{
  signedIn=false;assert.equal((await preferences.GET()).status,401);assert.equal((await savePreference({enabled:true,noticeVersion:policy.ACCOUNT_SEMANTIC_NOTICE_VERSION})).status,401);
  signedIn=true;process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT='0';
  assert.equal((await savePreference({enabled:true,noticeVersion:policy.ACCOUNT_SEMANTIC_NOTICE_VERSION})).status,409);
  assert.equal((await savePreference({enabled:true,noticeVersion:'old'})).status,400);
  assert.equal(prefCalls.length,0);
  process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT='1';process.env.BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION=policy.UNIFIED_SEMANTIC_NOTICE_VERSION;
  assert.deepEqual((await preferences.GET()).body,{enabled:false,available:true});
  assert.equal((await savePreference({enabled:true,noticeVersion:policy.ACCOUNT_SEMANTIC_NOTICE_VERSION})).status,200);
  assert.deepEqual(prefCalls.at(-1),{name:'set_account_semantic_preference',args:{p_enabled:true,p_notice_version:policy.ACCOUNT_SEMANTIC_NOTICE_VERSION}});
  process.env.BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT='0';
  assert.equal((await savePreference({enabled:false,noticeVersion:policy.ACCOUNT_SEMANTIC_NOTICE_VERSION})).status,200,'withdrawal remains available even during a provider outage');
  prefReadError=true;assert.equal((await preferences.GET()).status,503);
 }finally{for(const [i,k] of ['BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT','BANKVERTO_UNIFIED_SEMANTIC_NOTICE_VERSION'].entries())if(before[i]===undefined)delete process.env[k];else process.env[k]=before[i];}
 const midnightDate=india.indiaCalendarDate(new Date('2026-03-31T18:30:00Z'));
 let planningWrites=0;
 const planningDb={from:()=>({insert:()=>{planningWrites++;return {select:()=>({single:async()=>({data:{id},error:null})})}}})};
 const planning=compile('app/api/planning/route.ts',{
  'next/server':response,'@/lib/india':{indiaCalendarDate:()=>midnightDate},
  '@/lib/workflow-context':{workflowContext:async()=>({ca:false,s:planningDb,user:{id},workspaceId:workspace}),UUID:/^[0-9a-f-]{36}$/},
  '@/lib/transaction-filters':compile('lib/transaction-filters.ts'),'@/lib/decimal-format':compile('lib/decimal-format.ts'),
 });
 const snapshot={kind:'asset',name:'Test asset',currency:'INR',currentAmount:'100.01',asOf:'2026-04-01'};
 assert.equal((await planning.POST(request('/api/planning',snapshot))).status,201,'IST today is allowed before UTC midnight');
 assert.equal((await planning.POST(request('/api/planning',{...snapshot,asOf:'2026-04-02'}))).status,400,'IST tomorrow remains disallowed');assert.equal(planningWrites,1);
 const budgetRPC=[];
 const budgetDb={auth:db.auth,rpc:async(name,args)=>{budgetRPC.push({name,args});return {data:name==='ensure_personal_workspace'?workspace:[],error:null}},from:()=>{const q={select:()=>q,or:()=>q,order:async()=>({data:[],error:null})};return q}};
 const budget=compile('app/api/budgets/route.ts',{'next/server':response,'@/lib/india':{indiaCalendarDate:()=>midnightDate},'@/lib/supabase/server':{createClient:async()=>budgetDb},'@/lib/personal-commitments':compile('lib/personal-commitments.ts',{'./decimal-format.ts':compile('lib/decimal-format.ts')})});
 assert.equal((await budget.GET(new Request('https://example.test/api/budgets'))).status,200);
 assert.equal(budgetRPC.find(x=>x.name==='personal_budget_planning').args.p_month,'2026-04-01','default budget month switches at IST midnight');
 budgetRPC.length=0;
 await budget.GET(new Request('https://example.test/api/budgets?month=2025-12'));
 assert.equal(budgetRPC.find(x=>x.name==='personal_budget_planning').args.p_month,'2025-12-01','explicit historical months are preserved');
 let externalCalls=0;
 const external=async()=>{externalCalls++;throw Error('must not reach payment provider or billing mutation while live billing configuration is incomplete')};
 db.from=table=>{
  const data=table==='billing_plans'?{id:'target',code:'personal_plus',family:'personal',billing_interval:'monthly',active:true,razorpay_plan_id:'plan_target'}:table==='profiles'?{role:'admin'}:table==='payg_packs'?{id:'pack',code:'pages',active:true}:{id:'sub',user_id:id,status:'active',plan_id:'previous',razorpay_subscription_id:'sub_provider',billing_plans:{family:'personal'}};
  const q={select:()=>q,eq:()=>q,gt:()=>q,limit:()=>q,single:async()=>({data,error:null}),maybeSingle:async()=>({data,error:null})};return q;
 };
 db.rpc=async(name)=>{rpcCalls.push({name});if(name==='is_admin')return {data:true,error:null};assert.equal(name,'get_user_ca_workspaces');return {data:[{workspace_id:workspace,role:'owner'}],error:null}};
 const billing={...common,'@/lib/billing-readiness':{liveBillingReadiness:()=>billingReadiness.liveBillingReadiness({})},'@/lib/billing-bridge':{billingBridge:external,billingBridgeConfigured:()=>true},'@/lib/razorpay':new Proxy({},{get:()=>external})};
 for(const [file,body] of [['create-subscription',{planCode:'personal_plus'}],['create-payg-order',{packCode:'pages'}],['change-plan',{planCode:'personal_plus',subscriptionId:'sub'}],['sync-plans',{}]]){
  const route=compile('app/api/billing/'+file+'/route.ts',billing);
  const result=await route.POST(request('/api/billing/'+file,body));
  assert.equal(result.status,503,file);assert.equal(result.body.code,'billing_configuration_pending',file);assert.equal(externalCalls,0,file);
 }
 console.log('PASS unchecked/stale consent rejects before quota/auth mutations, accepted versions are forwarded, and incomplete paid readiness prevents all provider mutations');
})().catch(error=>{console.error(error);process.exitCode=1});
