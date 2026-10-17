import {paidCheckoutReadiness as paidLaunchReadiness} from '@/lib/legal-business';
import {billingBridge,billingBridgeConfigured} from '@/lib/billing-bridge';
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createRazorpayOrder, razorpayKeyId } from "@/lib/razorpay";

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{16,128}$/;

export async function POST(request: Request) {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({error:"Authentication required"},{status:401});

  const idempotencyKey=request.headers.get("idempotency-key")?.trim()??"";
  if(!IDEMPOTENCY_KEY_RE.test(idempotencyKey))return NextResponse.json({error:"A valid Idempotency-Key header is required."},{status:400});

  const body=await request.json().catch(()=>null) as {packCode?:unknown}|null;
  if(typeof body?.packCode!=="string")return NextResponse.json({error:"Invalid pack"},{status:400});

  const {data:pack}=await supabase.from("payg_packs").select("id,code,name,pages,amount_inr_paise,active").eq("code",body.packCode).eq("active",true).single();
  if(!pack)return NextResponse.json({error:"Pack not found"},{status:404});

  const {data:caWorkspaces,error:caError}=await supabase.rpc("get_user_ca_workspaces");
  if(caError||!caWorkspaces?.length)return NextResponse.json({error:"PAYG pages are available only for a CA Workspace."},{status:403});
  const managers=caWorkspaces.filter((w:any)=>w.role==="admin"||w.role==="owner");
  if(!managers.length)return NextResponse.json({error:"Only CA workspace owners or admins can purchase PAYG pages."},{status:403});

  const requestedWorkspaceId=new URL(request.url).searchParams.get("workspaceId");
  const workspace=requestedWorkspaceId?managers.find((w:any)=>w.workspace_id===requestedWorkspaceId):managers[0];
  if(!workspace)return NextResponse.json({error:"Workspace not found"},{status:404});
  const workspaceId=workspace.workspace_id;

  const {data:caSubscription}=await supabase.from("subscriptions").select("id").eq("workspace_id",workspaceId).eq("status","active").gt("current_period_end",new Date().toISOString()).limit(1).maybeSingle();
  if(!caSubscription)return NextResponse.json({error:"An active CA subscription is required before purchasing PAYG pages."},{status:403});
 if(!paidLaunchReadiness().ready)return NextResponse.json({error:'Paid checkout is unavailable until business disclosures and production arrangements are confirmed.',code:'paid_launch_pending'},{status:503});
  if(!billingBridgeConfigured())return NextResponse.json({error:"Trusted billing bridge configuration is incomplete."},{status:503});

  let claim:{payment_id:string;provider_id?:string|null;idempotent?:boolean};
  try{
    claim=await billingBridge({
      action:"reserve_payg",actor_id:user.id,workspace_id:workspaceId,pack_id:pack.id,idempotency_key:idempotencyKey,
    });
  }catch{
    return NextResponse.json({error:"Could not reserve this PAYG payment. Retry with the same Idempotency-Key."},{status:409});
  }

  if(claim.provider_id){
    try{
      return NextResponse.json({
        keyId:razorpayKeyId(),orderId:String(claim.provider_id),paymentTransactionId:claim.payment_id,
        pack:{code:pack.code,name:pack.name,pages:pack.pages,amountPaise:pack.amount_inr_paise},idempotent:true,
      });
    }catch{return NextResponse.json({error:"Payment provider configuration is incomplete."},{status:503});}
  }
  if(claim.idempotent){
    return NextResponse.json({error:"This PAYG payment request is already being created. Please retry shortly with the same Idempotency-Key."},{status:409});
  }

  try{
    const order=await createRazorpayOrder({
      amountPaise:pack.amount_inr_paise,
      receipt:`bv_${claim.payment_id.replace(/-/g,"").slice(0,32)}`,
      notes:{
        bankverto_user_id:user.id,
        bankverto_pack_code:pack.code,
        bankverto_payment_transaction_id:claim.payment_id,
      },
    });
    if(!order?.id)throw new Error("provider_order_missing");
    await billingBridge({
      action:"set_payg_order",actor_id:user.id,payment_id:claim.payment_id,provider_id:String(order.id),
    });
    return NextResponse.json({
      keyId:razorpayKeyId(),orderId:String(order.id),paymentTransactionId:claim.payment_id,
      pack:{code:pack.code,name:pack.name,pages:pack.pages,amountPaise:pack.amount_inr_paise},
    });
  }catch{
    return NextResponse.json({error:"Could not create payment order. Please retry with the same Idempotency-Key."},{status:502});
  }
}
