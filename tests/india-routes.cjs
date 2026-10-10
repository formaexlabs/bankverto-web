const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,overrides={}){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports;
}
const policy=compile('lib/legal-policy.ts');
const legal=compile('lib/legal-business.ts');
const response={NextResponse:{json:(body,init={})=>({body,status:init.status||200})}};
const id='00000000-0000-4000-8000-000000000001';
const workspace='00000000-0000-4000-8000-000000000002';
const request=(path,body)=>new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'india-checkout-0001'},body:JSON.stringify(body)});
(async()=>{
 let rpcCalls=[],signupCalls=[],signedIn=true;
 const db={auth:{getUser:async()=>({data:{user:signedIn?{id}:null}}),signUp:async(args)=>{signupCalls.push(args);return {data:{session:null},error:null}}},rpc:async(name,args)=>{rpcCalls.push({name,args});return {data:{documentId:id,jobId:id,storagePath:'private/test',uploaded:false},error:null}}};
 const common={'next/server':response,'@/lib/supabase/server':{createClient:async()=>db},'@/lib/legal-policy':policy};
 const upload=compile('app/api/upload/route.ts',common);
 const uploadBody={documentId:id,workspaceId:workspace,filename:'test.pdf',mimeType:'application/pdf',byteSize:100,sha256:'a'.repeat(64),processingNoticeVersion:policy.PROCESSING_NOTICE_VERSION};
 for(const patch of [{},{processingAcknowledged:false},{processingAcknowledged:'true'},{processingAcknowledged:true,processingNoticeVersion:'old'}]){
  assert.equal((await upload.POST(request('/api/upload',{...uploadBody,...patch}))).status,400);
  assert.equal(rpcCalls.length,0,'invalid acknowledgement cannot claim quota or prepare a document');
 }
 const prepared=await upload.POST(request('/api/upload',{...uploadBody,processingAcknowledged:true}));assert.equal(prepared.status,200);
 assert.equal(rpcCalls[0].name,'prepare_consented_statement_upload');assert.equal(rpcCalls[0].args.p_notice_version,policy.PROCESSING_NOTICE_VERSION);
 signedIn=false;assert.equal((await upload.POST(request('/api/upload',{...uploadBody,processingAcknowledged:true}))).status,401);assert.equal(rpcCalls.length,1);signedIn=true;
 const signup=compile('app/api/auth/signup/route.ts',common);
 const accepted={email:'adult@example.test',password:'test-only-strong-password',acceptTerms:true,confirmAdult:true,termsVersion:policy.TERMS_VERSION,privacyVersion:policy.PRIVACY_VERSION};
 for(const patch of [{confirmAdult:false},{acceptTerms:false},{termsVersion:'old'},{privacyVersion:'old'}]){
  assert.equal((await signup.POST(request('/api/auth/signup',{...accepted,...patch}))).status,400);assert.equal(signupCalls.length,0);
 }
 assert.equal((await signup.POST(request('/api/auth/signup',accepted))).status,200);
 assert.deepEqual(signupCalls[0].options.data,{terms_accepted:true,terms_version:policy.TERMS_VERSION,privacy_version:policy.PRIVACY_VERSION,adult_confirmed:true});
 let externalCalls=0;
 const external=async()=>{externalCalls++;throw Error('must not reach payment provider or billing mutation while legal readiness is pending')};
 db.from=table=>{
  const data=table==='billing_plans'?{id:'target',code:'personal_plus',family:'personal',billing_interval:'monthly',active:true,razorpay_plan_id:'plan_target'}:table==='profiles'?{role:'admin'}:table==='payg_packs'?{id:'pack',code:'pages',active:true}:{id:'sub',user_id:id,status:'active',plan_id:'previous',razorpay_subscription_id:'sub_provider',billing_plans:{family:'personal'}};
  const q={select:()=>q,eq:()=>q,gt:()=>q,limit:()=>q,single:async()=>({data,error:null}),maybeSingle:async()=>({data,error:null})};return q;
 };
 db.rpc=async(name)=>{rpcCalls.push({name});assert.equal(name,'get_user_ca_workspaces');return {data:[{workspace_id:workspace,role:'owner'}],error:null}};
 const billing={...common,'@/lib/legal-business':{paidLaunchReadiness:()=>legal.paidLaunchReadiness({})},'@/lib/billing-bridge':{billingBridge:external,billingBridgeConfigured:()=>true},'@/lib/razorpay':new Proxy({},{get:()=>external})};
 for(const [file,body] of [['create-subscription',{planCode:'personal_plus'}],['create-payg-order',{packCode:'pages'}],['change-plan',{planCode:'personal_plus',subscriptionId:'sub'}],['sync-plans',{}]]){
  const route=compile('app/api/billing/'+file+'/route.ts',billing);
  const result=await route.POST(request('/api/billing/'+file,body));
  assert.equal(result.status,503,file);assert.equal(result.body.code,'paid_launch_pending',file);assert.equal(externalCalls,0,file);
 }
 console.log('PASS unchecked/stale consent rejects before quota/auth mutations, accepted versions are forwarded, and incomplete paid readiness prevents all provider mutations');
})().catch(error=>{console.error(error);process.exitCode=1});
