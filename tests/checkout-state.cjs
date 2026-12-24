const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,mocks={}){
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;const original=mod.require.bind(mod);
 mod.require=name=>mocks[name]||original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
 return mod.exports;
}
(async()=>{
 const {checkoutState,isExpiredGrant,isUncompletedCheckout,upgradeBlockedMessage}=compile('lib/checkout-state.ts');
 const paidRow=code=>[{status:'active',razorpay_subscription_id:'sub_a'},{code,name:code}];
 const target=code=>({code,name:code});
 for(const [held,next] of [['personal_plus','personal_pro'],['personal_plus_annual','personal_pro'],['ca_solo','ca_practice'],['ca_practice','ca_firm_annual']])
  assert.equal(upgradeBlockedMessage(...paidRow(held),target(next)),null,held+' can upgrade to '+next);
 for(const [held,next] of [['personal_pro','personal_plus'],['ca_firm','ca_solo'],['personal_plus','personal_plus'],['personal_plus','personal_plus_annual']])
  assert.ok(upgradeBlockedMessage(...paidRow(held),target(next)),held+' cannot buy '+next);
 assert.ok(upgradeBlockedMessage({status:'active'},null,target('personal_pro')),'an unknown held plan is never replaced');
 assert.equal(isUncompletedCheckout({status:'authenticated'}),true);
 assert.equal(isUncompletedCheckout({status:'pending'}),true);
 assert.equal(isUncompletedCheckout({status:'pending',current_period_start:'2026-01-01T00:00:00Z'}),false,'a failed renewal is a paid plan');
 const grant={status:'active',razorpay_subscription_id:null,cancel_at_period_end:true,metadata:{grant_type:'admin_complimentary'},current_period_end:'2000-01-01T00:00:00Z'};
 assert.equal(checkoutState({status:'created'}),'pending_checkout');
 assert.equal(checkoutState(grant),'granted');
 assert.equal(checkoutState({status:'active',razorpay_subscription_id:'sub_a',cancel_at_period_end:true}),'ending');
 assert.equal(checkoutState({status:'halted'}),'payment_issue');
 assert.equal(isExpiredGrant(grant),true);
 assert.equal(isExpiredGrant({...grant,current_period_end:'2999-01-01T00:00:00Z'}),false);
 assert.equal(isExpiredGrant({...grant,razorpay_subscription_id:'sub_paid'}),false,'a paid row is never treated as expired here');

 let row,providerStatus,signedIn=true,cancels=[],bridge=[];
 const db={auth:{getUser:async()=>({data:{user:signedIn?{id:'user_one'}:null}})},from:()=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:row})};return q;}};
 const api=compile('app/api/billing/cancel-subscription/route.ts',{
  'next/server':{NextResponse:{json:(body,options={})=>({body,status:options.status||200})}},
  '@/lib/supabase/server':{createClient:async()=>db},
  '@/lib/billing-bridge':{billingBridgeConfigured:()=>true,billingBridge:async body=>{bridge.push(body);return {ok:true}}},
  '@/lib/razorpay':{fetchRazorpaySubscription:async()=>({status:providerStatus}),razorpayCancelSubscription:async(...args)=>{cancels.push(args)}},
 });
 const post=()=>api.POST(new Request('https://bankverto.example.test/api/billing/cancel-subscription',{method:'POST',body:JSON.stringify({subscriptionId:'local_sub'})}));
 row={id:'local_sub',status:'created',razorpay_subscription_id:'sub_unpaid'};
 providerStatus='created';assert.equal((await post()).status,200);
 assert.deepEqual(cancels,[['sub_unpaid',{atCycleEnd:false}]],'an unpaid checkout is cancelled immediately');
 assert.equal(bridge.at(-1).action,'cancel_pending_checkout');
 for(const status of ['authenticated','active','pending']){
  cancels=[];bridge=[];providerStatus=status;
  assert.equal((await post()).status,409,status+' checkout is never cancelled as abandoned');
  assert.equal(cancels.length+bridge.length,0);
 }
 cancels=[];providerStatus='expired';assert.equal((await post()).status,200);assert.equal(cancels.length,0);
 signedIn=false;assert.equal((await post()).status,401);
 console.log('PASS open-subscription states, expired grants and abandoned-checkout cancellation');
})().catch(e=>{console.error(e);process.exitCode=1});
