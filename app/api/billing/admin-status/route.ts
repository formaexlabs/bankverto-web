import {processingReadiness} from '@/lib/processing-readiness';
import {legalBusinessReadiness,paidLaunchReadiness} from '@/lib/legal-business';
import {liveBillingReadiness} from '@/lib/billing-readiness';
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
 const {data:adminAllowed,error:adminError}=await supabase.rpc('is_admin');
 if(adminError||adminAllowed!==true)return NextResponse.json({error:"Admin access required"},{status:403});

 const processing=await processingReadiness();
 const serverDatabaseConfigured=billingBridgeConfigured();
 const provider=await razorpayReadinessStatus();
 const webhook=razorpayWebhookRequirements();
 const checkoutConfiguration=liveBillingReadiness();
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
  financialProcessingConfigured:processing.ready,
  legalDisclosures:legalBusinessReadiness(),
  productionArrangements:paidLaunchReadiness(),
  checkoutConfiguration,
  webhook,
  serverDatabaseConfigured,
  plans:catalog.plans,
  payg:catalog.payg,
  readyForSync:provider.apiConfigured&&provider.webhookConfigured&&provider.providerReachable
    &&provider.mode==='live'&&serverDatabaseConfigured&&processing.ready&&checkoutConfiguration.ready,
  activated:catalog.plans.configured===catalog.plans.total
    && catalog.plans.active===catalog.plans.total
    && catalog.payg.total>0
    && catalog.payg.active===catalog.payg.total,
 },{headers:{"Cache-Control":"no-store, max-age=0"}});
}
