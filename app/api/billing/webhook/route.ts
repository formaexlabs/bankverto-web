import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {verifyRazorpayWebhook} from "@/lib/razorpay";

function adminClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error("Supabase server configuration is missing");
 return createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
}

export async function POST(request:Request){
 const raw=await request.text(),signature=request.headers.get("x-razorpay-signature"),eventId=request.headers.get("x-razorpay-event-id")?.trim();
 try{if(!signature||!verifyRazorpayWebhook(raw,signature))return NextResponse.json({error:"Invalid webhook signature"},{status:401});}
 catch{return NextResponse.json({error:"Webhook authentication failed"},{status:401});}
 if(!eventId)return NextResponse.json({error:"Missing webhook event id"},{status:400});
 let event:{id?:string;event?:string;payload?:Record<string,any>};
 try{event=JSON.parse(raw);}catch{return NextResponse.json({error:"Invalid webhook payload"},{status:400});}
 const supabase=adminClient();
 try{
  {
   const inserted=await supabase.from("billing_webhook_events").insert({razorpay_event_id:eventId,event_name:event.event||"unknown",payload:event.payload||{}});
   if(inserted.error?.code==="23505"){
    const existing=await supabase.from("billing_webhook_events").select("processed_at").eq("razorpay_event_id",eventId).maybeSingle();
    if(existing.error)throw existing.error;
    if(existing.data?.processed_at)return NextResponse.json({received:true,duplicate:true});
    return NextResponse.json({error:"Webhook is already being processed; retry requested."},{status:500});
   }
   if(inserted.error)throw inserted.error;
  }

  if(event.event?.startsWith("subscription.")){
   const entity=event.payload?.subscription?.entity,subscriptionId=entity?.id;
   if(subscriptionId){
    const map:Record<string,string>={"subscription.activated":"active","subscription.authenticated":"authenticated","subscription.charged":"active","subscription.pending":"pending","subscription.halted":"halted","subscription.cancelled":"cancelled","subscription.completed":"completed","subscription.expired":"expired"};
    const status=map[event.event]||"pending";
    const {data:localSub,error:localSubError}=await supabase.from("subscriptions").select("id,metadata").eq("razorpay_subscription_id",subscriptionId).maybeSingle();
    if(localSubError)throw localSubError;

    let planUpdate:{plan_id?:string;billing_interval?:string}={};
    if(entity.plan_id){
      const {data:providerPlan,error:providerPlanError}=await supabase.from("billing_plans").select("id,billing_interval").eq("razorpay_plan_id",String(entity.plan_id)).maybeSingle();
      if(providerPlanError)throw providerPlanError;
      if(providerPlan)planUpdate={plan_id:providerPlan.id,billing_interval:providerPlan.billing_interval};
    }

    const metadata={
      ...(localSub?.metadata&&typeof localSub.metadata==="object"?localSub.metadata:{}),
      razorpay_event:event.event,
      razorpay_status:entity.status??null,
      ...(planUpdate.plan_id?{plan_change:"reconciled",plan_code_provider_id:String(entity.plan_id)}:{})
    };

    const {error}=await supabase.from("subscriptions").update({
      ...planUpdate,
      status,
      razorpay_customer_id:entity.customer_id??null,
      current_period_start:entity.current_start?new Date(entity.current_start*1000).toISOString():null,
      current_period_end:entity.current_end?new Date(entity.current_end*1000).toISOString():null,
      cancel_at_period_end:entity.cancel_at_cycle_end===1||entity.cancel_at_cycle_end===true||status==="cancelled",
      metadata,
    }).eq("razorpay_subscription_id",subscriptionId);
    if(error)throw error;

    if(event.event==="subscription.charged"){
      const paymentEntity=event.payload?.payment?.entity;
      const subscriptionPayment=await supabase.from("subscriptions").select("id,user_id,workspace_id,plan_id").eq("razorpay_subscription_id",subscriptionId).maybeSingle();
      if(subscriptionPayment.error)throw subscriptionPayment.error;
      if(subscriptionPayment.data&&paymentEntity?.id){
       const {error:paymentError}=await supabase.from("payment_transactions").upsert({
        user_id:subscriptionPayment.data.user_id,workspace_id:subscriptionPayment.data.workspace_id,plan_id:subscriptionPayment.data.plan_id,
        subscription_id:subscriptionPayment.data.id,kind:"subscription",status:paymentEntity.status==="captured"?"captured":"authorized",
        amount_inr_paise:Number(paymentEntity.amount||0),currency:String(paymentEntity.currency||"INR"),
        razorpay_order_id:paymentEntity.order_id||null,razorpay_payment_id:paymentEntity.id,metadata:{webhook_event:event.event,invoice_id:paymentEntity.invoice_id||null}
       },{onConflict:"razorpay_payment_id"});
       if(paymentError)throw paymentError;
      }
    }
   }
  }

  if(["payment.captured","payment.authorized","payment.failed","order.paid"].includes(event.event||"")){
   const payment=event.payload?.payment?.entity,order=event.payload?.order?.entity,orderId=payment?.order_id||order?.id;
   if(orderId){
    const status=event.event==="payment.failed"?"failed":event.event==="payment.authorized"?"authorized":"captured";
    const {data:existingTx,error:existingTxError}=await supabase.from("payment_transactions").select("id,status,user_id,workspace_id,metadata").eq("razorpay_order_id",orderId).maybeSingle();
    if(existingTxError)throw existingTxError;
    const effectiveStatus=existingTx?.status==="captured"?"captured":status;
    const {data:tx,error:txError}=await supabase.from("payment_transactions").update({status:effectiveStatus,razorpay_payment_id:payment?.id??null,metadata:{...(existingTx?.metadata&&typeof existingTx.metadata==="object"?existingTx.metadata:{}),webhook_event:event.event,error:payment?.error_description??null}}).eq("razorpay_order_id",orderId).select("id,user_id,workspace_id,metadata").maybeSingle();
    if(txError)throw txError;
    if(effectiveStatus==="captured"&&tx){
      const packCode=tx.metadata?.pack_code;
      if(packCode){
       const {data:pack,error:packError}=await supabase.from("payg_packs").select("id,pages").eq("code",packCode).single();
       if(packError)throw packError;
       const {error:ledgerError}=await supabase.from("payg_credit_ledger").insert({user_id:tx.user_id,workspace_id:tx.workspace_id,pack_id:pack.id,payment_transaction_id:tx.id,pages_delta:pack.pages,reason:"payg_purchase"});
       if(ledgerError?.code!=="23505"&&ledgerError)throw ledgerError;
      }
    }
   }
  }

  const marked=await supabase.from("billing_webhook_events").update({processed_at:new Date().toISOString(),processing_error:null}).eq("razorpay_event_id",eventId);
  if(marked.error)throw marked.error;
  return NextResponse.json({received:true});
 }catch(error){
  console.error("Razorpay webhook processing error",error instanceof Error?error.message:"unknown");
  if(eventId){try{await adminClient().from("billing_webhook_events").update({processing_error:"processing_failed"}).eq("razorpay_event_id",eventId).is("processed_at",null);}catch{}}
  return NextResponse.json({error:"Webhook processing failed"},{status:500});
 }
}