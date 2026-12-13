// Exercise the actual handler and HMAC implementation with synthetic records.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');

function compile(path,overrides={}){
 const mod=new Module(path,module);mod.filename=path;mod.paths=module.paths;
 const originalRequire=mod.require.bind(mod);
 mod.require=name=>Object.hasOwn(overrides,name)?overrides[name]:originalRequire(name);
 mod._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},
 }).outputText,path);
 return mod.exports;
}

const original={RAZORPAY_KEY_ID:process.env.RAZORPAY_KEY_ID,RAZORPAY_KEY_SECRET:process.env.RAZORPAY_KEY_SECRET};
process.env.RAZORPAY_KEY_ID='rzp_test_synthetic';
process.env.RAZORPAY_KEY_SECRET='offline-fixture-only';
const provider=compile('lib/razorpay.ts');
let user={id:'user_owner'},configured=true,bridgeFails=false;
let status='created';
const mutations=[];
const records={
 payment_transactions:{id:'payment_record',user_id:'user_owner',razorpay_order_id:'order_synthetic'},
 subscriptions:{id:'subscription_record',user_id:'user_owner',razorpay_subscription_id:'sub_synthetic'},
};
const route=compile('app/api/billing/verify-checkout/route.ts',{
 'next/server':{NextResponse:{json:(data,init={})=>({data,status:init.status||200})}},
 '@/lib/razorpay':provider,
 '@/lib/billing/webhook-reconciliation':{reconcileVerifiedBillingWebhook:async()=>({duplicate:false})},
 '@/lib/billing-bridge':{
  billingBridgeConfigured:()=>configured,
  billingBridge:async payload=>{if(bridgeFails)throw Error('offline');mutations.push(payload)},
 },
 '@/lib/supabase/server':{createClient:async()=>({
  auth:{getUser:async()=>({data:{user}})},
  from:table=>{
   const filters=[];
   const query={select:()=>query,eq:(key,value)=>{filters.push([key,value]);return query},
    maybeSingle:async()=>{
     const record={...records[table],status};
     return {data:filters.every(([key,value])=>record[key]===value)?record:null,error:null};
    }};
   return query;
  },
 })},
});
const signature=value=>crypto.createHmac('sha256','offline-fixture-only').update(value).digest('hex');
const order={kind:'order',orderId:'order_synthetic',paymentId:'pay_synthetic',signature:signature('order_synthetic|pay_synthetic')};
const subscription={kind:'subscription',subscriptionId:'sub_synthetic',paymentId:'pay_synthetic',signature:signature('pay_synthetic|sub_synthetic')};
const post=body=>route.POST(new Request('https://bankverto.invalid/api/billing/verify-checkout',{
 method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
}));

(async()=>{
 try{
  user=null;assert.equal((await post(order)).status,401);user={id:'user_owner'};
  for(const malformed of [null,{},[],{...order,kind:'invalid'},{...order,orderId:''},{...order,signature:''}]){
   assert.equal((await post(malformed)).status,400);
  }
  assert.equal((await post({...order,signature:'00'.repeat(32)})).status,400);
  assert.equal(mutations.length,0);
  user={id:'user_other'};
  assert.equal((await post(order)).status,404);
  assert.equal((await post(subscription)).status,404);
  user={id:'user_owner'};
  assert.equal(mutations.length,0,'another user cannot authorize a signed payment');

  delete process.env.RAZORPAY_KEY_SECRET;
  assert.equal((await post(order)).status,503);
  assert.equal((await post(subscription)).status,503);
  process.env.RAZORPAY_KEY_SECRET='offline-fixture-only';
  assert.equal((await post(order)).status,200);
  assert.deepEqual(mutations,[{action:'authorize_payment',actor_id:user.id,payment_id:'payment_record',provider_id:'pay_synthetic'}]);
  assert.equal((await post(subscription)).status,200);
  assert.equal(mutations.length,1,'checkout callback cannot activate a subscription');
  status='captured';assert.equal((await post(order)).status,200);
  assert.equal(mutations.length,1,'already captured payment is not reauthorized');
  status='failed';records.payment_transactions.razorpay_payment_id=order.paymentId;
  assert.equal((await post(order)).status,409,'the known failed payment stays failed');
  records.payment_transactions.razorpay_payment_id='pay_previous_failed';
  assert.equal((await post({...order,signature:'00'.repeat(32)})).status,400);
  const retried=await post(order);
  assert.equal(retried.status,202,'a later signed attempt can wait for its capture webhook');
  assert.equal(retried.data.pending,true);
  assert.equal(mutations.length,1,'a retried callback cannot restore payment state or credit pages');
  status='created';bridgeFails=true;assert.equal((await post(order)).status,500);
  configured=false;assert.equal((await post(order)).status,503);
  assert.equal(mutations.length,1);
  console.log('PASS checkout authentication, stored IDs, real HMAC, ownership, missing-secret and authorization-only reconciliation');
 }finally{
  for(const [key,value] of Object.entries(original)){
   if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
 }
})().catch(error=>{console.error(error);process.exitCode=1});
