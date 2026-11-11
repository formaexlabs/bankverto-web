// Exercise the actual operator command against synthetic provider/bridge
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
  NEXT_PUBLIC_SUPABASE_URL:PRODUCTION_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-public-key',
  BANKVERTO_SERVICES_MODAL_KEY:'synthetic-key',BANKVERTO_SERVICES_MODAL_SECRET:'synthetic-secret',BANKVERTO_SERVICES_URL:'https://business-formaexlabs--bankverto-services-api.us-east.modal.run',BANKVERTO_SERVICES_SHARED_SECRET:'synthetic-bridge-secret',
 });
 process.argv.push('--activate');
 globalThis.fetch=async(input,init={})=>{
  const url=String(input);
  if(url.startsWith('https://api.razorpay.com/v1/plans?'))return json({items:remote});
  if(url==='https://api.razorpay.com/v1/plans'&&init.method==='POST'){
   const plan={...JSON.parse(init.body),id:'plan_synthetic_'+remote.length};remote.push(plan);writes.push('plan');return json(plan);
  }
  if(url==='https://business-formaexlabs--bankverto-services-api.us-east.modal.run/v1/internal/processing-readiness')return json({processor:'modal',version:1});
  if(url==='https://bankverto.com/api/billing/webhook'){
   const signature=crypto.createHmac('sha256',process.env.RAZORPAY_WEBHOOK_SECRET).update(init.body).digest('hex');
   return json({},init.headers['X-Razorpay-Signature']===signature?400:401);
  }
  if(url.startsWith(PRODUCTION_SUPABASE_URL+'/rest/v1/billing_plans?'))return json(plans);
  if(url==='https://business-formaexlabs--bankverto-services-api.us-east.modal.run/v1/internal/billing'){
   assert.equal(init.headers.Authorization,'Bearer synthetic-bridge-secret');
   const b=JSON.parse(init.body);assert.equal(b.actor_id,actor);
   if(b.action==='catalog_status')return json({plans:{total:10,configured:synced.size,active:activated?10:0},payg:{total:5,active:activated?5:0}});
   if(b.action==='sync_plan'){
    assert(remote.some(p=>p.id===b.provider_id));synced.set(b.plan_id,b.provider_id);writes.push('sync');return json({ok:true});
   }
   if(b.action==='activate_catalog'){
    assert.equal(synced.size,10,'activation follows all verified provider plans');activated=true;writes.push('activate');return json({ok:true});
   }
  }
  throw Error('Unexpected external request: '+url);
 };
 await import('../scripts/sync-live-billing.mjs');
 assert.equal(remote.length,10);assert.equal(synced.size,10);assert.equal(activated,true);
 assert.equal(writes.filter(x=>x==='plan').length,10);
 assert.equal(writes.at(-1),'activate');
 console.log('PASS actual live catalog operator command: exact plans, owner bridge, webhook preflight, activation after verification and no customer charges');
}finally{
 globalThis.fetch=originalFetch;process.argv.splice(0,process.argv.length,...originalArgs);
 for(const key of Object.keys(process.env))if(!(key in originalEnv))delete process.env[key];
 Object.assign(process.env,originalEnv);
}
