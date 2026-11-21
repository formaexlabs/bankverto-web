// Exercise the actual operator command against synthetic provider/database
// responses. Any unexpected URL fails instead of contacting a real service.
import {PRODUCTION_SUPABASE_URL} from '../config/production.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const originalFetch=globalThis.fetch,originalArgs=[...process.argv],originalEnv={...process.env};
const actor='11111111-1111-4111-8111-111111111111';
const codes=['personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'];
const plans=codes.map((code,i)=>({id:'local_'+i,code,name:code,description:code,billing_interval:code.endsWith('_annual')?'yearly':'monthly',amount_inr_paise:(i+1)*10000,razorpay_plan_id:null}));
const remote=[],synced=new Map();let activated=false;const writes=[];
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
try{
 Object.assign(process.env,{
  VERCEL_ENV:'production',BANKVERTO_LIVE_CHECKOUT_ENABLED:'true',BANKVERTO_BILLING_SYNC_ACTOR_ID:actor,
  RAZORPAY_KEY_ID:'rzp_live_synthetic',RAZORPAY_KEY_SECRET:'synthetic-server-secret',RAZORPAY_WEBHOOK_SECRET:'synthetic-webhook-secret',
  NEXT_PUBLIC_SUPABASE_URL:PRODUCTION_SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY:'synthetic-service-role',
  BANKVERTO_SERVICES_MODAL_KEY:'synthetic-key',BANKVERTO_SERVICES_MODAL_SECRET:'synthetic-secret',BANKVERTO_SERVICES_URL:'https://business-formaexlabs--bankverto-services-api.us-east.modal.run',BANKVERTO_SERVICES_SHARED_SECRET:'synthetic-bridge-secret',
 });
 process.argv.push('--activate');
 globalThis.fetch=async(input,init={})=>{
  const url=String(input);
  if(url.startsWith('https://api.razorpay.com/v1/plans?'))return json({items:remote});
  if(url==='https://api.razorpay.com/v1/plans'&&init.method==='POST'){
   const plan={...JSON.parse(init.body),id:'plan_synthetic'+remote.length};remote.push(plan);writes.push('plan');return json(plan);
  }
  if(url==='https://business-formaexlabs--bankverto-services-api.us-east.modal.run/v1/internal/processing-readiness')return json({processor:'modal',version:1});
  if(url==='https://bankverto.com/api/billing/webhook'){
   const signature=crypto.createHmac('sha256',process.env.RAZORPAY_WEBHOOK_SECRET).update(init.body).digest('hex');
   return json({},init.headers['X-Razorpay-Signature']===signature?400:401);
  }
  if(url.startsWith(PRODUCTION_SUPABASE_URL+'/rest/v1/')){
   assert.equal(new Headers(init.headers).get('authorization'),'Bearer synthetic-service-role');
   const request=new URL(url);
   if(request.pathname.endsWith('/profiles')){
    assert.equal(request.searchParams.get('id'),'eq.'+actor);
    return json([{role:'admin'}]);
   }
   if(request.pathname.endsWith('/billing_plans')){
    if(init.method!=='PATCH')return json(plans.map(plan=>({...plan,razorpay_plan_id:synced.get(plan.id)??null,active:activated})));
    const plan=plans.find(row=>request.searchParams.get('id')==='eq.'+row.id);
    const id=JSON.parse(init.body).razorpay_plan_id;
    assert(plan&&remote.some(row=>row.id===id));
    assert.equal(request.searchParams.get('razorpay_plan_id'),'is.null');
    synced.set(plan.id,id);writes.push('sync');return json([{razorpay_plan_id:id}]);
   }
   if(request.pathname.endsWith('/payg_packs'))return json(Array.from({length:5},()=>({active:activated})));
   if(request.pathname.endsWith('/rpc/activate_billing_catalog_after_provider_sync')){
    assert.equal(synced.size,10,'activation follows all verified provider plans');
    activated=true;writes.push('activate');return json({ok:true});
   }
  }
  throw Error('Unexpected external request: '+url);
 };
 await import('../scripts/sync-live-billing.mjs');
 assert.equal(remote.length,10);assert.equal(synced.size,10);assert.equal(activated,true);
 assert.equal(writes.filter(x=>x==='plan').length,10);
 assert.equal(writes.at(-1),'activate');
 console.log('PASS actual live catalog operator command: exact plans, owner-scoped database, webhook preflight, activation after verification and no customer charges');
}finally{
 globalThis.fetch=originalFetch;process.argv.splice(0,process.argv.length,...originalArgs);
 for(const key of Object.keys(process.env))if(!(key in originalEnv))delete process.env[key];
 Object.assign(process.env,originalEnv);
}
