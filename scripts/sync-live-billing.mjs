// Explicit operator command, never an automatic prebuild hook. No customer
// subscriptions, orders, charges or refunds are created by this command.
import {PRODUCTION_SUPABASE_HOST} from '../config/production.mjs';
import {createClient} from '@supabase/supabase-js';
import {liveBillingReadiness} from '../lib/billing-readiness.ts';
import {processingReadiness} from '../lib/processing-readiness.ts';
import {createRazorpayPlan,findRazorpayPlanByCode,razorpayReadinessStatus,verifyRazorpayWebhook} from '../lib/razorpay.ts';
import crypto from 'node:crypto';

const codes=['personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'];
const actor=process.env.BANKVERTO_BILLING_SYNC_ACTOR_ID?.trim();
if(!process.argv.includes('--activate'))throw Error('Explicit --activate is required for live catalog changes');
if(!actor||!/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(actor))throw Error('Verified billing operator ID is required');
if(!liveBillingReadiness().ready)throw Error('Live production billing configuration is incomplete');
if(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname!==PRODUCTION_SUPABASE_HOST)throw Error('Expected Bankverto production database');
const provider=await razorpayReadinessStatus();
if(!provider.providerReachable||provider.mode!=='live')throw Error('Live Razorpay authentication failed');
if(!(await processingReadiness()).ready)throw Error('Production statement processing is unavailable');

// Prove delivery reaches the deployed signature handler without recording an
// event: a correctly signed malformed body must fail validation, not auth.
const payload='{}';
const signature=crypto.createHmac('sha256',process.env.RAZORPAY_WEBHOOK_SECRET).update(payload).digest('hex');
if(!verifyRazorpayWebhook(payload,signature))throw Error('Webhook signing self-check failed');
const endpoint='https://bankverto.com/api/billing/webhook';
for(const [sig,expected] of [['0'.repeat(64),401],[signature,400]]){
 const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Razorpay-Signature':sig},body:payload,signal:AbortSignal.timeout(20000)});
 if(response.status!==expected)throw Error('Production webhook signature/validation check failed');
}

const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{
 auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
});
const databaseDeadline=()=>AbortSignal.timeout(25000);
const profile=await db.from('profiles').select('role').eq('id',actor).abortSignal(databaseDeadline()).maybeSingle();
if(profile.error||profile.data?.role!=='admin')throw Error('Verified billing administrator is required');
const {data:plans,error}=await db.from('billing_plans').select('id,code,name,description,billing_interval,amount_inr_paise,razorpay_plan_id').in('code',codes).order('sort_order').abortSignal(databaseDeadline());
if(error||plans?.length!==codes.length)throw Error('Production paid catalog is incomplete or unavailable');
// Validate the full catalog before any provider mutation.
for(const p of plans){
 if(!Number.isSafeInteger(p.amount_inr_paise)||p.amount_inr_paise<100||!['monthly','yearly'].includes(p.billing_interval))throw Error('Invalid catalog terms: '+p.code);
}
for(const p of plans){
 const spec={code:p.code,amountPaise:p.amount_inr_paise,period:p.billing_interval};
 let remote=await findRazorpayPlanByCode(spec);
 if(p.razorpay_plan_id&&(!remote||remote.id!==p.razorpay_plan_id))throw Error('Stored provider plan conflict: '+p.code);
 if(!remote)remote=await createRazorpayPlan({...spec,name:`Bankverto ${p.name} ${p.billing_interval}`,description:p.description||`Bankverto ${p.name}`});
 if(!remote?.id)throw Error('Provider plan missing: '+p.code);
 // Re-fetch exact provider terms before persisting even a newly created plan.
 const verified=await findRazorpayPlanByCode(spec);
 if(verified?.id!==remote.id)throw Error('Provider plan verification failed: '+p.code);
 if(!p.razorpay_plan_id){
  const update=await db.from('billing_plans').update({razorpay_plan_id:remote.id}).eq('id',p.id)
   .is('razorpay_plan_id',null).select('razorpay_plan_id').abortSignal(databaseDeadline()).maybeSingle();
  if(update.error)throw Error('Catalog synchronization failed: '+p.code);
  if(!update.data){
   const check=await db.from('billing_plans').select('razorpay_plan_id').eq('id',p.id).abortSignal(databaseDeadline()).maybeSingle();
   if(check.error||check.data?.razorpay_plan_id!==remote.id)throw Error('Catalog synchronization conflict: '+p.code);
  }
 }
 console.log('Verified live plan:',p.code);
}
const activated=await db.rpc('activate_billing_catalog_after_provider_sync').abortSignal(databaseDeadline());
if(activated.error||activated.data==null)throw Error('Catalog activation failed');
const [paid,packs]=await Promise.all([
 db.from('billing_plans').select('active,razorpay_plan_id').in('code',codes).abortSignal(databaseDeadline()),
 db.from('payg_packs').select('active').abortSignal(databaseDeadline()),
]);
if(paid.error||packs.error||!paid.data||!packs.data)throw Error('Activated catalog could not be read');
const status={
 plans:{total:paid.data.length,configured:paid.data.filter(p=>p.razorpay_plan_id).length,active:paid.data.filter(p=>p.active).length},
 payg:{total:packs.data.length,active:packs.data.filter(p=>p.active).length},
};
if(status.plans.total!==10||status.plans.configured!==10||status.plans.active!==10||status.payg.total!==5||status.payg.active!==5)throw Error('Catalog activation did not reconcile');
console.log('LIVE_BILLING_CATALOG_READY',JSON.stringify(status));
