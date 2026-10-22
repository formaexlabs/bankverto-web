import {billingBridge,billingBridgeConfigured} from '@/lib/billing-bridge';
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {verifyRazorpayOrderSignature,verifyRazorpaySubscriptionSignature} from "@/lib/razorpay";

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
    if(payment.status==="captured")return NextResponse.json({ok:true,kind:"order"});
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
    return NextResponse.json({ok:true,kind:"order"});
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
    return NextResponse.json({ok:true,kind:"subscription",status:sub.status});
  }

  return NextResponse.json({error:"Invalid verification kind."},{status:400});
}
