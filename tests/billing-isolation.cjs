const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(path,overrides={}){
 const mod=new Module(path,module);mod.filename=path;mod.paths=module.paths;
 const original=mod.require.bind(mod);
 mod.require=name=>Object.hasOwn(overrides,name)?overrides[name]:original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,path);
 return mod.exports;
}
const legal=compile('lib/legal-business.ts');
const fixture={BANKVERTO_BILLING_TEST_MODE:'true',VERCEL_ENV:'preview',
 VERCEL_PROJECT_ID:'prj_QO7ZLdTG4Gt4IuUwOwkp2KKVBUtU',
 VERCEL_GIT_COMMIT_REF:'codex/razorpay-checkout-completion',
 NEXT_PUBLIC_SUPABASE_URL:'https://jqxxewugoesmeovcycti.supabase.co',
 PROCESSING_API_URL:'https://bankverto-processing-test-formaexlabs-projects.vercel.app',
 RAZORPAY_KEY_ID:'rzp_test_synthetic',PROCESSING_SHARED_SECRET:'synthetic-test-bridge',
 PROCESSING_DEPLOYMENT_BYPASS_SECRET:'synthetic-test-protection'};
assert.equal(legal.isolatedBillingTestMode(fixture),true);
assert.equal(legal.paidCheckoutReadiness(fixture).ready,true);
assert.equal(legal.paidLaunchReadiness(fixture).ready,false,'sandbox cannot certify production arrangements');
for(const key of Object.keys(fixture).filter(k=>k!=='PROCESSING_DEPLOYMENT_BYPASS_SECRET')){
 assert.equal(legal.paidCheckoutReadiness({...fixture,[key]:''}).ready,false,key);
}
for(const overrides of [{VERCEL_ENV:'production'},
 {VERCEL_PROJECT_ID:'other-project'},{VERCEL_GIT_COMMIT_REF:'main'},
 {NEXT_PUBLIC_SUPABASE_URL:'https://efauuvcfhevoqwzuwhvo.supabase.co'},
 {PROCESSING_API_URL:'https://bankverto-processing.vercel.app'},
 {PROCESSING_API_URL:fixture.PROCESSING_API_URL+'/attacker'},
 {RAZORPAY_KEY_ID:'rzp_live_synthetic'}]){
 assert.equal(legal.paidCheckoutReadiness({...fixture,...overrides}).ready,false);
}
const saved={};for(const key of Object.keys(fixture)){saved[key]=process.env[key];process.env[key]=fixture[key]}
let user={id:'synthetic-admin'},admin=true,providerCalls=0,bridgeCalls=0;
const codes=['personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'];
const route=compile('app/api/billing/sync-plans/route.ts',{
 'next/server':{NextResponse:{json:(data,init={})=>({data,status:init.status||200})}},
 '@/lib/legal-business':legal,
 '@/lib/billing-bridge':{billingBridgeConfigured:()=>true,billingBridge:async()=>{bridgeCalls++;return {activation:{paid_plans_active:10}}}},
 '@/lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user}})},
  rpc:async()=>({data:admin,error:null}),from:()=>({select:()=>({in:()=>({order:async()=>({data:codes.map(code=>({id:code,code,name:code,billing_interval:code.endsWith('annual')?'yearly':'monthly',amount_inr_paise:19900})),error:null})})})})})},
 '@/lib/razorpay':{razorpayReadinessStatus:async()=>({mode:'test',apiConfigured:true,webhookConfigured:true,providerReachable:true}),
  findRazorpayPlanByCode:async()=>null,createRazorpayPlan:async spec=>{providerCalls++;return{id:'plan_'+spec.code}}},
});
const originalFetch=globalThis.fetch;
(async()=>{
 try{
  user=null;assert.equal((await route.POST()).status,401);user={id:'synthetic-admin'};
  admin=false;assert.equal((await route.POST()).status,403);admin=true;
  process.env.VERCEL_ENV='production';assert.equal((await route.POST()).status,503);
  assert.equal(providerCalls,0);assert.equal(bridgeCalls,0);
  process.env.VERCEL_ENV='preview';assert.equal((await route.POST()).status,200);
  assert.equal(providerCalls,10);assert.equal(bridgeCalls,11);
  const bridge=compile('lib/billing-bridge.ts',{'server-only':{},'./legal-business':legal});
  const calls=[];globalThis.fetch=async(url,init)=>{calls.push({url,init});return{ok:true,json:async()=>({ok:true})}};
  await bridge.billingBridge({action:'catalog_status'});
  assert.equal(calls[0].url,fixture.PROCESSING_API_URL+'/v1/internal/billing');
  assert.equal(calls[0].init.headers['x-vercel-protection-bypass'],fixture.PROCESSING_DEPLOYMENT_BYPASS_SECRET);
  process.env.VERCEL_ENV='production';await bridge.billingBridge({action:'catalog_status'});
  assert.equal(calls[1].init.headers['x-vercel-protection-bypass'],undefined,'sandbox platform credential never sent outside the isolated Preview');
  console.log('PASS isolated test configuration, production fail-closed behavior, admin sync boundary and scoped bridge protection credential');
 }finally{
  globalThis.fetch=originalFetch;
  for(const [key,value] of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value}
 }
})().catch(error=>{console.error(error);process.exitCode=1});
