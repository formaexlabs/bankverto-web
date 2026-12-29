import {liveBillingReadiness} from '@/lib/billing-readiness';
import {processingReadiness} from '@/lib/processing-readiness';
import {NextResponse} from "next/server";
import {billingBridge,BillingBridgeError,billingBridgeConfigured} from "@/lib/billing-bridge";
import {createClient} from "@/lib/supabase/server";
import {createRazorpayPlan,findRazorpayPlanByCode,razorpayReadinessStatus} from "@/lib/razorpay";

const SYNCABLE_CODES=[
 "personal_plus","personal_pro","personal_plus_annual","personal_pro_annual",
 "ca_solo","ca_practice","ca_firm","ca_solo_annual","ca_practice_annual","ca_firm_annual",
] as const;

export async function POST(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const {data:adminAllowed,error:adminError}=await supabase.rpc('is_admin');
 if(adminError||adminAllowed!==true)return NextResponse.json({error:"Admin access required"},{status:403});
 if(!liveBillingReadiness().ready)return NextResponse.json({error:'Live billing configuration is incomplete.',code:'billing_configuration_pending'},{status:503});
 if(!billingBridgeConfigured())return NextResponse.json({error:"Trusted billing bridge configuration is incomplete."},{status:503});
 const providerReadiness=await razorpayReadinessStatus();
 if(providerReadiness.mode!=='live')
  return NextResponse.json({error:"Live Razorpay keys are required for production plan synchronization; never activate real subscriptions using test-mode plan IDs."},{status:503});
 if(!providerReadiness.apiConfigured||!providerReadiness.webhookConfigured||!providerReadiness.providerReachable){
  return NextResponse.json({error:"Razorpay production API credentials, webhook signing, and provider connectivity must all be ready before plan synchronization."},{status:503});
 }
 if(!(await processingReadiness()).ready)return NextResponse.json({error:'Statement processing must be available before activating paid plans.'},{status:503});

 const {data:plans,error:readError}=await supabase.from("billing_plans")
  .select("id,code,name,description,billing_interval,amount_inr_paise,razorpay_plan_id,active")
  .in("code",[...SYNCABLE_CODES]).order("sort_order");
 if(readError)return NextResponse.json({error:"Billing catalog could not be loaded."},{status:503});
 if((plans||[]).length!==SYNCABLE_CODES.length)return NextResponse.json({error:"Billing catalog is incomplete; provider sync was not started."},{status:409});

 const synced:string[]=[];const recovered:string[]=[];const alreadyConfigured:string[]=[];
 const allPlans=plans||[];
 for(const plan of allPlans){
  if(!plan.amount_inr_paise||!["monthly","yearly"].includes(plan.billing_interval)){
   return NextResponse.json({error:"A paid plan has invalid commercial terms; provider sync was stopped.",planCode:plan.code,synced,recovered},{status:409});
  }
 }

 const configuredPlans=allPlans.filter(plan=>typeof plan.razorpay_plan_id==="string"&&plan.razorpay_plan_id.trim().length>0);
 const missingPlans=allPlans.filter(plan=>!configuredPlans.includes(plan));

 // Pass 1: Verify every already-configured plan before creating any missing plan in Razorpay.
 for(const plan of configuredPlans){
  let reason:string|undefined;
  try{
   const spec={code:plan.code,amountPaise:Number(plan.amount_inr_paise),period:plan.billing_interval as "monthly"|"yearly"};
   const providerPlan=await findRazorpayPlanByCode(spec);
   if(!providerPlan){
    reason="exact_term_plan_missing";
    throw new Error("razorpay_plan_conflict");
   }
   if(String(providerPlan.id)!==String(plan.razorpay_plan_id)){
    reason="configured_plan_id_mismatch";
    throw new Error("razorpay_plan_conflict");
   }
   alreadyConfigured.push(plan.code);
  }catch(error){
   const code=error instanceof Error?error.message:"provider_sync_failed";
   if(code==="razorpay_plan_conflict"||(error instanceof BillingBridgeError&&error.status===409))return NextResponse.json({
    error:"A Razorpay plan carrying this Bankverto plan code has different terms or is duplicated. Resolve the provider catalog before activation.",
    planCode:plan.code,
    reason:reason||(code==="razorpay_plan_conflict"?"duplicate_exact_term_plan":"catalog_sync_conflict"),
    synced,recovered,alreadyConfigured,
   },{status:409});
   return NextResponse.json({
    error:"Razorpay plan synchronization stopped safely. Retry later; existing provider plans will be recovered by Bankverto plan code rather than recreated.",
    planCode:plan.code,synced,recovered,alreadyConfigured,
   },{status:503});
  }
 }

 // Pass 2: Recover by notes or create missing plans, then persist incrementally.
 for(const plan of missingPlans){
  try{
   const spec={code:plan.code,amountPaise:Number(plan.amount_inr_paise),period:plan.billing_interval as "monthly"|"yearly"};
   let providerPlan=await findRazorpayPlanByCode(spec);
   const wasRecovered=Boolean(providerPlan);
   if(!providerPlan){
    providerPlan=await createRazorpayPlan({...spec,name:`Bankverto ${plan.name} ${plan.billing_interval}`,description:plan.description||`Bankverto ${plan.name}`});
   }
   if(!providerPlan?.id)throw new Error("razorpay_plan_response_invalid");
   await billingBridge({
    action:"sync_plan",actor_id:user.id,plan_id:plan.id,provider_id:String(providerPlan.id),
   });
   (wasRecovered?recovered:synced).push(plan.code);
  }catch(error){
   const code=error instanceof Error?error.message:"provider_sync_failed";
   if(code==="razorpay_plan_conflict"||(error instanceof BillingBridgeError&&error.status===409))return NextResponse.json({
    error:"A Razorpay plan carrying this Bankverto plan code has different terms or is duplicated. Resolve the provider catalog before activation.",
    planCode:plan.code,
    reason:code==="razorpay_plan_conflict"?"duplicate_exact_term_plan":"catalog_sync_conflict",
    synced,recovered,alreadyConfigured,
   },{status:409});
   return NextResponse.json({
    error:"Razorpay plan synchronization stopped safely. Retry later; existing provider plans will be recovered by Bankverto plan code rather than recreated.",
    planCode:plan.code,synced,recovered,alreadyConfigured,
   },{status:503});
  }
 }
 try{
  const activation=await billingBridge<{activation:unknown}>({action:"activate_catalog",actor_id:user.id});
  return NextResponse.json({
   synced,recovered,alreadyConfigured,activated:true,activation:activation.activation,total:SYNCABLE_CODES.length,
  });
 }catch{
  return NextResponse.json({
   error:"All Razorpay plans are synchronized, but Bankverto catalog activation is still pending. Retry plan sync after the trusted billing bridge issue is resolved.",
   synced,recovered,alreadyConfigured,activationPending:true,total:SYNCABLE_CODES.length,
  },{status:503});
 }
}
