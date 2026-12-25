const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,overrides){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=name=>overrides[name]||original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return mod.exports;
}
let entitlement={data:false,error:null},calls=[],writes=0;
const s={
 rpc:async(name,args)=>{calls.push({name,args});return name==='has_plan_feature'?entitlement:{data:true,error:null}},
 from:()=>{writes++;throw Error('direct table writes are not allowed')},
};
const route=compile('app/api/personal/subscriptions/route.ts',{
 'next/server':{NextResponse:{json:(body,init={})=>({body,status:init.status||200})}},
 '@/lib/personal-workspace-context':{personalWorkspaceContext:async()=>({s,user:{id:'user'},workspaceId:'workspace'})},
 '@/lib/india':{indiaCalendarDate:()=>'2026-01-01'},
 '@/lib/subscription-normalization':{mergeSubscriptionInsights:()=>[],normalizeSubscriptionCounterparty:name=>({canonicalKey:name.toUpperCase(),displayName:name})},
 '@/lib/subscriptions/cancel-guides':{classifyRecurringItem:()=> 'subscription',computeExpectedEndDate:()=> '2026-01-31'},
});
const request=(method,body)=>new Request('https://example.test/api/personal/subscriptions',{method,body:JSON.stringify(body)});
const rpcNames=()=>calls.map(c=>c.name);
const attempts=[['POST',{subscriptionId:'row'}],['POST',{merchantName:'Netflix'}],['POST',{action:'cancel_requested',merchantName:'Netflix'}],['PATCH',{subscriptionId:'row'}]];
(async()=>{
 for(const [method,body] of attempts){
  calls=[];
  const result=await route[method](request(method,body));
  assert.equal(result.status,403,`free workspace ${method} is refused`);
  assert.equal(result.body.code,'plan_required');
  assert.deepEqual(calls,[{name:'has_plan_feature',args:{p_user_id:'user',p_workspace_id:'workspace',p_feature_key:'subscription_calendar'}}],'no mutation RPC runs');
 }
 assert.equal(writes,0,'a free workspace never reaches the table');
 entitlement={data:null,error:{message:'down'}};
 for(const [method,body] of attempts)assert.equal((await route[method](request(method,body))).status,503,'unverified plan fails closed');
 assert.equal(writes,0);
 entitlement={data:true,error:null};
 calls=[];
 for(const [method,body] of attempts)assert.equal((await route[method](request(method,body))).status,200,`paid workspace ${method} proceeds`);
 assert.deepEqual(rpcNames().filter(n=>n!=='has_plan_feature'),['stop_personal_subscription','stop_personal_subscription','mark_personal_subscription_cancel_started','resume_personal_subscription']);
 assert.equal(writes,0,'no direct table write even for a paid workspace');
 console.log('PASS subscription writes require the workspace entitlement');
})().catch(error=>{console.error(error);process.exitCode=1});
