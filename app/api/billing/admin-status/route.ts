import {legalBusinessReadiness,paidLaunchReadiness} from '@/lib/legal-business';
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {billingBridge,billingBridgeConfigured} from "@/lib/billing-bridge";
import {razorpayReadinessStatus,razorpayWebhookRequirements} from "@/lib/razorpay";

export const dynamic="force-dynamic";

type CatalogStatus={
 plans:{total:number;configured:number;active:number};
 payg:{total:number;active:number};
};

export async function GET(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const {data:profile}=await supabase.from("profiles").select("role").eq("id",user.id).single();
 if(profile?.role!=="admin")return NextResponse.json({error:"Admin access required"},{status:403});

 const financialPermission=await supabase.rpc('financial_ai_processing_ready');
 const serverDatabaseConfigured=billingBridgeConfigured();
 const provider=await razorpayReadinessStatus();
 const webhook=razorpayWebhookRequirements();
 let catalog:CatalogStatus={plans:{total:10,configured:0,active:0},payg:{total:5,active:0}};
 if(serverDatabaseConfigured){
  try{
   catalog=await billingBridge<CatalogStatus>({action:"catalog_status",actor_id:user.id});
  }catch{
   return NextResponse.json({error:"Trusted billing catalog status could not be loaded."},{status:503});
  }
 }
 return NextResponse.json({
  ...provider,
  financialProcessingPermissionConfirmed:!financialPermission.error&&financialPermission.data===true,
  legalDisclosures:legalBusinessReadiness(),
  productionArrangements:paidLaunchReadiness(),
  webhook,
  serverDatabaseConfigured,
  plans:catalog.plans,
  payg:catalog.payg,
  readyForSync:provider.apiConfigured&&provider.webhookConfigured&&serverDatabaseConfigured&&paidLaunchReadiness().ready,
  activated:catalog.plans.configured===catalog.plans.total
    && catalog.plans.active===catalog.plans.total
    && catalog.payg.total>0
    && catalog.payg.active===catalog.payg.total,
 },{headers:{"Cache-Control":"no-store, max-age=0"}});
}
