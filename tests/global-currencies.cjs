const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function compile(file,mocks={}){
 const mod=new Module(file,module);mod.filename=require('node:path').resolve(file);mod.paths=module.paths;
 const original=mod.require.bind(mod);mod.require=name=>Object.hasOwn(mocks,name)?mocks[name]:original(name);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
 return mod.exports;
}
(async()=>{
 const currencies=compile('lib/currencies.ts');
 assert.equal(currencies.suggestedCurrency('US'),'USD');
 assert.equal(currencies.suggestedCurrency('GB'),'GBP');
 assert.equal(currencies.suggestedCurrency('AE'),'AED');
 assert.equal(currencies.suggestedCurrency('JP'),'JPY');
 assert.equal(currencies.suggestedCurrency('XX'),null);
 const catalogue={plans:{plus:{GBP:{currency:'GBP',amount_minor:234,provider_plan_id:'plan_gbp'}}},packs:{}};
 assert.equal(currencies.automaticBillingCurrency(catalogue,'GBP'),'GBP');
 assert.equal(currencies.automaticBillingCurrency(catalogue,'USD'),'INR','an unavailable local currency never invents a price');
 assert.equal(currencies.automaticBillingCurrency(catalogue,null),'INR','unknown location uses the configured base currency');
 assert.equal(currencies.automaticBillingCurrency({plans:{},packs:{}},'GBP'),'INR','unactivated international catalogue stays INR');
 assert.equal(currencies.automaticBillingCurrency({plans:{x:{GBP:{currency:'USD',amount_minor:2}}},packs:{}},'GBP'),'INR','a mismatched currency key cannot select a quote');
 const checkoutSource=fs.readFileSync('app/(public)/pricing/PricingCheckout.tsx','utf8');
 assert(!checkoutSource.includes('localStorage'),'a stale browser currency choice cannot override geolocation');
 assert(!checkoutSource.includes('chooseCurrency'),'billing currency has no manual picker');

 assert.equal(currencies.formatMinor(1234,'USD'),'USD\u00a012.34');
 assert.equal(currencies.formatMinor(1234,'JPY'),'JPY\u00a01,234');
 assert.equal(currencies.formatMinor(1230,'KWD'),'KWD\u00a01.230');
 assert.equal(currencies.formatMinor(Number.MAX_SAFE_INTEGER,'USD'),'USD\u00a090,071,992,547,409.91');
 assert.throws(()=>currencies.formatMinor(1,'ZZZ'));
 assert.equal(currencies.priceFor(null,'plans','personal_plus','USD',14900),null);
 const provider=compile('lib/razorpay.ts');
 const originalFetch=global.fetch;
 process.env.RAZORPAY_KEY_ID='rzp_test_synthetic';process.env.RAZORPAY_KEY_SECRET='synthetic-secret';
 try{
  let orderBody;
  global.fetch=async(url,init)=>{orderBody=JSON.parse(init.body);return Response.json({id:'order_jpy'})};
  await provider.createRazorpayOrder({amountPaise:1234,currency:'JPY',receipt:'synthetic_jpy',notes:{}});
  assert.equal(orderBody.currency,'JPY');assert.equal(orderBody.amount,1234);
  await assert.rejects(()=>provider.createRazorpayOrder({amountPaise:1234,currency:'KWD',receipt:'synthetic_kwd',notes:{}}));
  global.fetch=async()=>Response.json({id:'plan_usd',period:'monthly',interval:1,item:{currency:'USD',amount:200}});
  await provider.verifyRazorpayPlanPrice({planId:'plan_usd',currency:'USD',amountMinor:200,period:'monthly'});
  await assert.rejects(()=>provider.verifyRazorpayPlanPrice({planId:'plan_usd',currency:'USD',amountMinor:199,period:'monthly'}));
 }finally{global.fetch=originalFetch;delete process.env.RAZORPAY_KEY_ID;delete process.env.RAZORPAY_KEY_SECRET;}
 const actor='11223344-1234-4321-8123-112233445566', subscription='66223344-1234-4321-8123-112233445566';
 let allowed=true, writes=[];
 const direct=compile('lib/billing-bridge.ts',{
  'server-only':{}, './currencies':currencies,
  './supabase/service-admin':{serviceAdminConfigured:()=>true,createServiceAdmin:()=>({
   from(table){
    const filters={}; let patch;
    const query={
     select:()=>query,
     eq:(column,value)=>{filters[column]=value;return query;},
     is:(column,value)=>{filters[column]=value;return query;},
     update:(value)=>{patch=value;return query;},
     maybeSingle:async()=>{
      if(table==='profiles')return {data:{id:actor,role:'user'},error:null};
      assert.equal(table,'subscriptions');
      assert.equal(filters.id,subscription);
      assert.equal(filters.user_id,actor);
      if(!allowed)return {data:null,error:null};
      if(patch){writes.push({patch,filters});return {data:{id:subscription},error:null};}
      return {data:{id:subscription,metadata:{billing_price:{currency:'INR'}},razorpay_subscription_id:null},error:null};
     },
    };
    return query;
   },
  })},
 });
 const reserve={action:'set_subscription_provider',actor_id:actor,subscription_id:subscription,provider_id:'sub_fixture'};
 allowed=false;
 await assert.rejects(()=>direct.billingBridge(reserve),{status:404});
 allowed=true;
 await assert.rejects(()=>direct.billingBridge({...reserve,metadata:{billing_price:{currency:'USD'}}}),{status:409});
 assert.equal(writes.length,0);
 await direct.billingBridge(reserve);
 assert.deepEqual(writes[0],{patch:{razorpay_subscription_id:'sub_fixture'},
  filters:{id:subscription,user_id:actor,razorpay_subscription_id:null}});
 const previousCatalog=process.env.BILLING_LOCAL_PRICES_JSON;
 try{
  process.env.BILLING_LOCAL_PRICES_JSON=JSON.stringify({plans:{personal_plus:{GBP:{active:true,amount_minor:100,provider_plan_id:'plan_fixture'}}}});
  const publicCatalog=await direct.billingBridge({action:'currency_catalog'});
  assert.deepEqual(publicCatalog.plans.personal_plus.GBP,{currency:'GBP',amount_minor:100});
 }finally{
  if(previousCatalog===undefined)delete process.env.BILLING_LOCAL_PRICES_JSON;
  else process.env.BILLING_LOCAL_PRICES_JSON=previousCatalog;
 }
 let catalogueFails=false;
 const geo=compile('app/api/billing/currencies/route.ts',{
  'next/server':{NextResponse:{json:(body,options={})=>({body,...options})}},
  '@/lib/currencies':currencies,
  '@/lib/billing-readiness':{liveBillingReadiness:()=>({ready:true})},
  '@/lib/billing-bridge':{billingBridge:async()=>{if(catalogueFails)throw Error('offline');return {plans:{},packs:{}}}},
 });
 const request=new Request('https://example.test/api/billing/currencies',{headers:{'x-vercel-ip-country':'GB','x-forwarded-for':'1.2.3.4'}});
 delete process.env.VERCEL;
 assert.equal((await geo.GET(request)).body.suggestedCurrency,null,'untrusted self-hosted headers never imply location');
 process.env.VERCEL='1';
 assert.equal((await geo.GET(request)).body.suggestedCurrency,'GBP');
 assert.equal((await geo.GET(request)).body.currency,'INR','a location suggestion cannot enable a missing foreign catalogue');
 catalogueFails=true;
 let response=await geo.GET(request);
 assert.deepEqual(response.body.catalog,{plans:{},packs:{}});
 assert.equal(response.headers['Cache-Control'],'private, no-store');
 const plan={id:'local_plan',code:'personal_plus',name:'Plus',family:'personal',billing_interval:'monthly',active:true,amount_inr_paise:14900,razorpay_plan_id:'plan_inr'};
 const usd={currency:'USD',amount_minor:200,provider_plan_id:'plan_usd',product_id:plan.id,product_code:plan.code};
 let saved=null,created=0,reserved=[],providerPriceCalls=0,providerMismatch=false;
 const db={auth:{getUser:async()=>({data:{user:{id:'user_one'}}})},from:()=>{
  const q={select:()=>q,eq:()=>q,in:()=>q,is:()=>q,order:()=>q,limit:()=>q,single:async()=>({data:plan}),maybeSingle:async()=>({data:saved}),
   then:(done,fail)=>Promise.resolve({data:saved?[saved]:[]}).then(done,fail)};return q;
 }};
 const api=compile('app/api/billing/create-subscription/route.ts',{
  'next/server':{NextResponse:{json:(body,options={})=>({body,status:options.status||200})}},
  '@/lib/checkout-state':compile('lib/checkout-state.ts'),
  '@/lib/supabase/server':{createClient:async()=>db},
  '@/lib/billing-readiness':{liveBillingReadiness:()=>({ready:true})},
  '@/lib/billing-bridge':{billingBridgeConfigured:()=>true,billingBridge:async payload=>{if(payload.action==='resolve_price')return usd;reserved.push(payload);return {subscription_id:'local_sub'}}},
  '@/lib/razorpay':{razorpayKeyId:()=> 'rzp_live_synthetic',razorpaySubscriptionTotalCount:()=>120,
   createRazorpaySubscription:async input=>{created++;assert([usd.provider_plan_id,plan.razorpay_plan_id].includes(input.planId));return {id:'sub_usd'}},
   verifyRazorpayPlanPrice:async input=>{providerPriceCalls++;assert.equal(input.currency,'USD');if(providerMismatch)throw Error('mismatched provider price')},
   razorpayCancelSubscription:async()=>{throw Error('unexpected cancellation')},findRazorpaySubscriptionByCheckout:async()=>null},
 });
 const purchase=(currency='USD',amount=200)=>new Request('https://example.test/api/billing/create-subscription',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'synthetic-checkout-key'},body:JSON.stringify({planCode:plan.code,currency,expectedAmountMinor:amount})});
 response=await api.POST(purchase());assert.equal(response.status,200);assert.equal(response.body.billingPrice.currency,'USD');assert.equal(created,1);assert.equal(reserved[0].currency,'USD');assert.deepEqual(reserved[0].metadata.billing_price,usd);assert.equal(providerPriceCalls,1);
 response=await api.POST(purchase('USD',199));assert.equal(response.status,409);assert.equal(created,1,'a changed quote never creates a subscription');
 providerMismatch=true;response=await api.POST(purchase());assert.equal(response.status,409);assert.equal(created,1,'a provider/config mismatch never charges');
 saved={id:'saved_sub',plan_id:plan.id,status:'created',razorpay_subscription_id:'sub_saved',metadata:{checkout_key:'synthetic-checkout-key',billing_price:usd}};
 response=await api.POST(purchase('INR',14900));assert.equal(response.status,409,'saved foreign checkout cannot be resumed as INR');
 response=await api.POST(purchase());assert.equal(response.status,200);assert.equal(response.body.subscriptionId,'sub_saved');assert.equal(created,1,'same currency resumes the saved checkout');
 saved=null;providerMismatch=false;
 response=await api.POST(purchase('INR',14900));assert.equal(response.status,200);
 const nativeReserve=reserved.filter(item=>item.action==='reserve_subscription').at(-1);
 assert.equal(Object.hasOwn(nativeReserve,'currency'),false,'INR remains compatible with the previous bridge during staged deployment');
 console.log('PASS geographic suggestions, exact 0/2/3-decimal display, provider price verification, quote changes and currency-safe checkout retries');
})().catch(error=>{console.error(error);process.exitCode=1});
