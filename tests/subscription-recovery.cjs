const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(mocks){
 const file='app/api/billing/create-subscription/route.ts',mod=new Module(file,module);
 mod.filename=file;mod.paths=module.paths;const original=mod.require.bind(mod);
 mod.require=name=>mocks[name]||original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
 return mod.exports;
}
function checkoutStateModule(){
 const mod=new Module('lib/checkout-state.ts',module);
 mod._compile(ts.transpileModule(fs.readFileSync('lib/checkout-state.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,'lib/checkout-state.ts');
 return mod.exports;
}
(async()=>{
 const plan={id:'local_plan',code:'personal_plus',name:'Plus',family:'personal',billing_interval:'monthly',active:true,razorpay_plan_id:'plan_live'};
 const saved={id:'local_sub',status:'created',plan_id:plan.id,razorpay_subscription_id:'sub_unpaid',metadata:{checkout_key:'original-checkout-key'}};
 let row={...saved},signedIn=true,created=0,lookups=[],bridge=[],filters=[],others=[],remote={},cancels=[],cancelFails=false;
 const plans={different_plan:{code:'personal_pro',name:'Pro'},local_plan:{code:'personal_plus',name:'Plus'}};
 const db={auth:{getUser:async()=>({data:{user:signedIn?{id:'user_one'}:null}})},from:table=>{
  const q={select:()=>q,eq:(key,value)=>{filters.push([table,key,value,'eq']);return q},in:()=>q,is:(key,value)=>{filters.push([table,key,value,'is']);return q},order:()=>q,limit:()=>q,
   then:(done,fail)=>Promise.resolve({data:[row,...others].filter(Boolean).map(item=>({billing_plans:plans[item.plan_id],...item}))}).then(done,fail),
   single:async()=>({data:plan}),maybeSingle:async()=>({data:row})};return q;
 }};
 const api=compile({
  'next/server':{NextResponse:{json:(body,options={})=>({body,status:options.status||200})}},
  '@/lib/supabase/server':{createClient:async()=>db},
  '@/lib/checkout-state':checkoutStateModule(),
  '@/lib/billing-readiness':{liveBillingReadiness:()=>({ready:true})},
  '@/lib/billing-bridge':{billingBridgeConfigured:()=>true,billingBridge:async body=>{bridge.push(body);return {subscription_id:'new'}}},
  '@/lib/razorpay':{razorpayKeyId:()=> 'rzp_live_synthetic',razorpaySubscriptionTotalCount:()=>120,
   createRazorpaySubscription:async()=>{created++;throw Error('duplicate provider subscription')},
   razorpayCancelSubscription:async(...args)=>{if(cancelFails)throw Error('provider busy');cancels.push(args)},
   fetchRazorpaySubscription:async id=>remote[id]??{status:'created',paid_count:0},
   findRazorpaySubscriptionByCheckout:async input=>{lookups.push(input);return {id:'sub_recovered'}}},
 });
 const request=()=>new Request('https://bankverto.example.test/api/billing/create-subscription',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'refreshed-browser-key'},body:JSON.stringify({planCode:plan.code})});
 let result=await api.POST(request());
 assert.equal(result.status,200);assert.equal(result.body.subscriptionId,'sub_unpaid');
 assert(filters.some(([table,key,value])=>table==='subscriptions'&&key==='user_id'&&value==='user_one'),'recovery is account-scoped');
 assert(filters.some(([table,key,value,op])=>table==='subscriptions'&&key==='workspace_id'&&value===null&&op==='is'),'personal recovery cannot select a CA subscription');
 // A paid row blocks the same or a lower plan.
 for(const status of ['active','halted','paused']){
  row={...saved,status};result=await api.POST(request());assert.equal(result.status,409,status+' plan is not bought twice');
 }
 row={...saved,status:'active',plan_id:'different_plan'};assert.equal((await api.POST(request())).status,409,'no downgrade through checkout');
 assert.equal(cancels.length,0);
 // An unfinished checkout for another plan is replaced, never a blocker.
 const unpaidPro={...saved,plan_id:'different_plan'};
 const attempt=async(current,fail=false)=>{row=current;bridge=[];cancels=[];cancelFails=fail;created=0;const response=await api.POST(request());cancelFails=false;return response;};
 for(const status of ['created','authenticated','pending']){
  await attempt({...unpaidPro,status});
  assert.deepEqual(cancels,[['sub_unpaid',{atCycleEnd:false}]],status+' checkout is cancelled at the provider');
  assert.deepEqual(bridge.slice(0,2).map(call=>call.action),['supersede_checkout','reserve_subscription']);
  assert.equal(bridge[0].metadata,undefined);
 }
 await attempt(unpaidPro,true);
 assert.equal(bridge[0].metadata.provider_cancel,'required','a failed provider cancellation is queued for retry');
 assert.equal(bridge[1].action,'reserve_subscription');
 remote={sub_unpaid:{status:'active',paid_count:1}};result=await attempt(unpaidPro);
 assert.equal(result.status,409);assert.equal(result.body.code,'payment_confirming');
 assert.equal(bridge.length+cancels.length+created,0,'a charged checkout is never cancelled');
 remote={};cancels=[];bridge=[];created=0;
 row={...saved,razorpay_subscription_id:null};result=await api.POST(request());
 assert.equal(result.status,200);assert.equal(result.body.subscriptionId,'sub_recovered');
 assert.equal(lookups.at(-1).checkoutKey,'original-checkout-key','timeout recovery must use the original provider lookup key');
 assert.equal(bridge.at(-1).metadata.checkout_key,'original-checkout-key');
 assert.equal(created,0,'refresh recovery never creates another provider subscription');
 signedIn=false;assert.equal((await api.POST(request())).status,401);
 console.log('PASS refreshed unpaid checkout reuses original provider subscription/key, with ownership, plan and paid-state isolation and abandoned-checkout replacement');
})().catch(e=>{console.error(e);process.exitCode=1});
