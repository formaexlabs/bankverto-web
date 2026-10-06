import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {billingBridgeConfigured} from "@/lib/billing-bridge";
import {razorpayReadinessStatus} from "@/lib/razorpay";

export const dynamic="force-dynamic";

const SYNCABLE_CODES=[
 "personal_plus","personal_pro","personal_plus_annual","personal_pro_annual",
 "ca_solo","ca_practice","ca_firm","ca_solo_annual","ca_practice_annual","ca_firm_annual",
];

export async function GET(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const {data:profile}=await supabase.from("profiles").select("role").eq("id",user.id).single();
 if(profile?.role!=="admin")return NextResponse.json({error:"Admin access required"},{status:403});

 const [{data:plans,error:plansError},{data:packs,error:packsError},provider]=await Promise.all([
  supabase.from("billing_plans").select("code,active,razorpay_plan_id").in("code",SYNCABLE_CODES),
  supabase.from("payg_packs").select("code,active"),
  razorpayReadinessStatus(),
 ]);
 if(plansError||packsError)return NextResponse.json({error:"Billing readiness could not be loaded."},{status:503});

 const paidPlans=plans||[];
 const payg=packs||[];
 const serverDatabaseConfigured=billingBridgeConfigured();
 return NextResponse.json({
  ...provider,
  serverDatabaseConfigured,
  plans:{
   total:SYNCABLE_CODES.length,
   configured:paidPlans.filter(p=>Boolean(p.razorpay_plan_id)).length,
   active:paidPlans.filter(p=>p.active).length,
  },
  payg:{
   total:payg.length,
   active:payg.filter(p=>p.active).length,
  },
  readyForSync:provider.apiConfigured&&provider.webhookConfigured&&serverDatabaseConfigured,
  activated:paidPlans.length===SYNCABLE_CODES.length
    && paidPlans.every(p=>p.active&&Boolean(p.razorpay_plan_id))
    && payg.length>0&&payg.every(p=>p.active),
 },{headers:{"Cache-Control":"no-store, max-age=0"}});
}
