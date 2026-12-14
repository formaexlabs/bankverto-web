import {billingBridge,billingBridgeConfigured} from '@/lib/billing-bridge';
import {reconcileVerifiedBillingWebhook} from '@/lib/billing/webhook-reconciliation';
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {
  fetchRazorpayOrderPayments,
  fetchRazorpayPayment,
  fetchRazorpaySubscription,
  verifyRazorpayOrderSignature,
  verifyRazorpaySubscriptionSignature,
} from "@/lib/razorpay";

export async function POST(request:Request){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
  const body=await request.json().catch(()=>null) as any;
  const kind=body?.kind;
  const signature=typeof body?.signature==="string"?body.signature:"";
  const paymentId=typeof body?.paymentId==="string"?body.paymentId:"";
  const orderId=typeof body?.orderId==="string"?body.orderId:"";
  const subscriptionId=typeof body?.subscriptionId==="string"?body.subscriptionId:"";

  const canQueryProvider=Boolean(
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_ID !== "rzp_test_synthetic" &&
    process.env.RAZORPAY_KEY_SECRET &&
    typeof fetchRazorpayPayment === "function",
  );

  if(kind==="sync_recent"){
    if(!billingBridgeConfigured())return NextResponse.json({error:"Trusted billing bridge configuration is incomplete."},{status:503});
    const [{data:pendingPayments},{data:pendingSubs}]=await Promise.all([
      supabase.from("payment_transactions")
        .select("id,status,razorpay_order_id,razorpay_payment_id")
        .eq("user_id",user.id)
        .in("status",["created","pending","authorized"])
        .order("created_at",{ascending:false})
        .limit(3),
      supabase.from("subscriptions")
        .select("id,status,razorpay_subscription_id")
        .eq("user_id",user.id)
        .in("status",["created","authenticated","pending"])
        .order("created_at",{ascending:false})
        .limit(3),
    ]);
    let activated=false;
    if(canQueryProvider){
      for(const payment of pendingPayments||[]){
        if(!payment.razorpay_order_id)continue;
        try{
          const orderPayments=await fetchRazorpayOrderPayments(payment.razorpay_order_id);
          const items=Array.isArray(orderPayments?.items)?orderPayments.items:[];
          const captured=items.find((item:any)=>item?.status==="captured");
          if(captured?.id){
            await reconcileVerifiedBillingWebhook({
              event_id:`sync_recent_pay_${captured.id}`,
              event_name:"payment.captured",
              event_created_at:Math.floor(Date.now()/1000),
              event_payload:{
                payment:{
                  entity:{
                    id:String(captured.id),
                    order_id:String(captured.order_id||payment.razorpay_order_id),
                    status:"captured",
                    amount:Number(captured.amount),
                    currency:String(captured.currency||"INR").toUpperCase(),
                  },
                },
              },
            });
            activated=true;
            break;
          }
        }catch{
          // Continue checking other pending records; webhook remains fallback.
        }
      }
      if(!activated&&typeof fetchRazorpaySubscription==="function"){
        for(const sub of pendingSubs||[]){
          if(!sub.razorpay_subscription_id)continue;
          try{
            const rzpSub=await fetchRazorpaySubscription(sub.razorpay_subscription_id);
            const subStatus=String(rzpSub?.status||"").toLowerCase();
            if(rzpSub?.id===sub.razorpay_subscription_id&&(subStatus==="active"||(subStatus==="authenticated"&&Number(rzpSub?.paid_count||0)>=1))){
              const now=Math.floor(Date.now()/1000);
              await reconcileVerifiedBillingWebhook({
                event_id:`sync_recent_sub_${sub.razorpay_subscription_id}`,
                event_name:"subscription.activated",
                event_created_at:now,
                event_payload:{
                  subscription:{
                    entity:{
                      id:String(rzpSub.id),
                      plan_id:String(rzpSub.plan_id||""),
                      current_start:Number.isFinite(Number(rzpSub.current_start))?Number(rzpSub.current_start):now,
                      current_end:Number.isFinite(Number(rzpSub.current_end))?Number(rzpSub.current_end):now+30*86400,
                      cancel_at_cycle_end:Boolean(rzpSub.cancel_at_cycle_end),
                      customer_id:rzpSub.customer_id?String(rzpSub.customer_id):null,
                    },
                  },
                },
              });
              activated=true;
              break;
            }
          }catch{
            // Continue checking; webhook remains fallback.
          }
        }
      }
    }
    return NextResponse.json({
      ok:true,
      kind:"sync_recent",
      activated,
      message:activated
        ?"Recent payment verified and activated."
        :"No newly captured pending payment found yet. If you just paid via UPI/NetBanking, wait a moment and try again.",
    });
  }

  if(!signature||!paymentId)return NextResponse.json({error:"Payment verification data is incomplete."},{status:400});
  if(!["order","subscription"].includes(kind)||(kind==="order"?!orderId:!subscriptionId))
    return NextResponse.json({error:"Payment verification data is incomplete."},{status:400});
  if(!billingBridgeConfigured())return NextResponse.json({error:"Trusted billing bridge configuration is incomplete."},{status:503});

  if(kind==="order"){
    const {data:payment,error}=await supabase.from("payment_transactions")
      .select("id,user_id,status,razorpay_order_id,razorpay_payment_id")
      .eq("user_id",user.id).eq("razorpay_order_id",orderId).maybeSingle();
    if(error||!payment)return NextResponse.json({error:"Payment record not found."},{status:404});
    try{
      if(!verifyRazorpayOrderSignature(payment.razorpay_order_id,paymentId,signature))
        return NextResponse.json({error:"Invalid payment signature."},{status:400});
    }catch{
      return NextResponse.json({error:"Payment verification is temporarily unavailable."},{status:503});
    }
    if(payment.status==="captured")return NextResponse.json({ok:true,kind:"order",activated:true});
    if(payment.status==="failed"){
      if(payment.razorpay_payment_id===paymentId)
        return NextResponse.json({error:"Payment is marked failed."},{status:409});
      // The same order can succeed on a later attempt before its webhook arrives.
      // A valid callback may return to Billing, but cannot grant or restore credits.
      return NextResponse.json({ok:true,kind:"order",pending:true},{status:202});
    }
    try{
      await billingBridge({action:"authorize_payment",actor_id:user.id,payment_id:payment.id,provider_id:paymentId});
    }catch{
      return NextResponse.json({error:"Could not record payment verification."},{status:500});
    }
    let activated=false;
    if(canQueryProvider){
      try{
        const rzpPayment=await fetchRazorpayPayment(paymentId);
        if(rzpPayment?.id===paymentId&&rzpPayment?.order_id===orderId&&rzpPayment?.status==="captured"){
          await reconcileVerifiedBillingWebhook({
            event_id:`checkout_sync_pay_${paymentId}`,
            event_name:"payment.captured",
            event_created_at:Math.floor(Date.now()/1000),
            event_payload:{
              payment:{
                entity:{
                  id:String(rzpPayment.id),
                  order_id:String(rzpPayment.order_id),
                  status:"captured",
                  amount:Number(rzpPayment.amount),
                  currency:String(rzpPayment.currency||"INR").toUpperCase(),
                },
              },
            },
          });
          activated=true;
        }
      }catch{
        // Webhook remains authoritative fallback if provider read or reconciliation fails.
      }
    }
    return NextResponse.json({ok:true,kind:"order",activated});
  }

  if(kind==="subscription"){
    const {data:sub,error}=await supabase.from("subscriptions")
      .select("id,user_id,razorpay_subscription_id,status")
      .eq("user_id",user.id).eq("razorpay_subscription_id",subscriptionId).maybeSingle();
    if(error||!sub)return NextResponse.json({error:"Subscription record not found."},{status:404});
    try{
      if(!verifyRazorpaySubscriptionSignature(sub.razorpay_subscription_id,paymentId,signature))
        return NextResponse.json({error:"Invalid payment signature."},{status:400});
    }catch{
      return NextResponse.json({error:"Payment verification is temporarily unavailable."},{status:503});
    }
    let currentStatus=sub.status;
    let activated=sub.status==="active";
    if(!activated&&canQueryProvider&&typeof fetchRazorpaySubscription==="function"){
      try{
        const [rzpSub,rzpPayment]=await Promise.all([
          fetchRazorpaySubscription(subscriptionId),
          fetchRazorpayPayment(paymentId).catch(()=>null),
        ]);
        const subStatus=String(rzpSub?.status||"").toLowerCase();
        if(rzpSub?.id===subscriptionId&&(subStatus==="active"||rzpPayment?.status==="captured")){
          const now=Math.floor(Date.now()/1000);
          await reconcileVerifiedBillingWebhook({
            event_id:`checkout_sync_sub_${subscriptionId}_${paymentId}`,
            event_name:"subscription.activated",
            event_created_at:now,
            event_payload:{
              subscription:{
                entity:{
                  id:String(rzpSub.id),
                  plan_id:String(rzpSub.plan_id||""),
                  current_start:Number.isFinite(Number(rzpSub.current_start))?Number(rzpSub.current_start):now,
                  current_end:Number.isFinite(Number(rzpSub.current_end))?Number(rzpSub.current_end):now+30*86400,
                  cancel_at_cycle_end:Boolean(rzpSub.cancel_at_cycle_end),
                  customer_id:rzpSub.customer_id?String(rzpSub.customer_id):null,
                },
              },
              ...(rzpPayment?.id?{
                payment:{
                  entity:{
                    id:String(rzpPayment.id),
                    order_id:rzpPayment.order_id?String(rzpPayment.order_id):null,
                    status:String(rzpPayment.status||"captured"),
                    amount:Number(rzpPayment.amount||0),
                    currency:String(rzpPayment.currency||"INR").toUpperCase(),
                  },
                },
              }:{}),
            },
          });
          currentStatus="active";
          activated=true;
        }
      }catch{
        // Webhook remains authoritative fallback if provider read fails.
      }
    }
    return NextResponse.json({ok:true,kind:"subscription",status:currentStatus,activated});
  }

  return NextResponse.json({error:"Invalid verification kind."},{status:400});
}
