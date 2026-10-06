import {NextResponse} from "next/server";
import {adminClientConfigured,createAdminClient} from "@/lib/supabase/admin";
import {createClient} from "@/lib/supabase/server";
import {createRazorpayPlan,findRazorpayPlanByCode} from "@/lib/razorpay";

const SYNCABLE_CODES=[
 "personal_plus","personal_pro","personal_plus_annual","personal_pro_annual",
 "ca_solo","ca_practice","ca_firm","ca_solo_annual","ca_practice_annual","ca_firm_annual",
] as const;

export async function POST(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const {data:profile}=await supabase.from("profiles").select("role").eq("id",user.id).single();
 if(profile?.role!=="admin")return NextResponse.json({error:"Admin access required"},{status:403});
 if(!adminClientConfigured())return NextResponse.json({error:"Server billing database configuration is incomplete."},{status:503});

 const {data:plans,error:readError}=await supabase.from("billing_plans")
  .select("id,code,name,description,billing_interval,amount_inr_paise,razorpay_plan_id,active")
  .in("code",[...SYNCABLE_CODES]).order("sort_order");
 if(readError)return NextResponse.json({error:"Billing catalog could not be loaded."},{status:503});
 if((plans||[]).length!==SYNCABLE_CODES.length)return NextResponse.json({error:"Billing catalog is incomplete; provider sync was not started."},{status:409});

 const admin=createAdminClient();
 const synced:string[]=[];const recovered:string[]=[];const alreadyConfigured:string[]=[];
 for(const plan of plans||[]){
  if(!plan.amount_inr_paise||!["monthly","yearly"].includes(plan.billing_interval)){
   return NextResponse.json({error:"A paid plan has invalid commercial terms; provider sync was stopped.",planCode:plan.code,synced,recovered},{status:409});
  }
  try{
   const spec={code:plan.code,amountPaise:Number(plan.amount_inr_paise),period:plan.billing_interval as "monthly"|"yearly"};
   let providerPlan=await findRazorpayPlanByCode(spec);
   if(plan.razorpay_plan_id){
    if(!providerPlan||String(providerPlan.id)!==String(plan.razorpay_plan_id))throw new Error("razorpay_plan_conflict");
    alreadyConfigured.push(plan.code);
    continue;
   }
   const wasRecovered=Boolean(providerPlan);
   if(!providerPlan){
    providerPlan=await createRazorpayPlan({...spec,name:`Bankverto ${plan.name} ${plan.billing_interval}`,description:plan.description||`Bankverto ${plan.name}`});
   }
   if(!providerPlan?.id)throw new Error("razorpay_plan_response_invalid");
   const update=await admin.from("billing_plans").update({razorpay_plan_id:String(providerPlan.id)})
    .eq("id",plan.id).is("razorpay_plan_id",null).select("id").maybeSingle();
   if(update.error)throw new Error("billing_plan_sync_write_failed");
   if(!update.data){
    const current=await admin.from("billing_plans").select("razorpay_plan_id").eq("id",plan.id).single();
    if(current.error||current.data?.razorpay_plan_id!==String(providerPlan.id))throw new Error("billing_plan_sync_race");
   }
   (wasRecovered?recovered:synced).push(plan.code);
  }catch(error){
   const code=error instanceof Error?error.message:"provider_sync_failed";
   if(code==="razorpay_plan_conflict")return NextResponse.json({
    error:"A Razorpay plan carrying this Bankverto plan code has different terms or is duplicated. Resolve the provider catalog before activation.",
    planCode:plan.code,synced,recovered,alreadyConfigured,
   },{status:409});
   return NextResponse.json({
    error:"Razorpay plan synchronization stopped safely. Retry later; existing provider plans will be recovered by Bankverto plan code rather than recreated.",
    planCode:plan.code,synced,recovered,alreadyConfigured,
   },{status:503});
  }
 }
 const activation=await admin.rpc("activate_billing_catalog_after_provider_sync");
 if(activation.error){
  return NextResponse.json({
   error:"All Razorpay plans are synchronized, but Bankverto catalog activation is still pending. Retry plan sync after the database activation issue is resolved.",
   synced,recovered,alreadyConfigured,activationPending:true,total:SYNCABLE_CODES.length,
  },{status:503});
 }
 return NextResponse.json({
  synced,recovered,alreadyConfigured,activated:true,activation:activation.data,total:SYNCABLE_CODES.length,
 });
}
