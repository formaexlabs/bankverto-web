import {createAdminClient} from '@/lib/supabase/admin';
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

  if(kind==="order"){
    if(!orderId||!verifyRazorpayOrderSignature(orderId,paymentId,signature))
      return NextResponse.json({error:"Invalid payment signature."},{status:400});
    const {data:payment,error}=await supabase.from("payment_transactions")
      .select("id,user_id,status,razorpay_order_id")
      .eq("user_id",user.id).eq("razorpay_order_id",orderId).maybeSingle();
    if(error||!payment)return NextResponse.json({error:"Payment record not found."},{status:404});
    if(payment.status==="captured")return NextResponse.json({ok:true,kind:"order"});
    if(payment.status==="failed")return NextResponse.json({error:"Payment is marked failed."},{status:409});
    const {error:updateError}=await createAdminClient().from('payment_transactions').update({
      razorpay_payment_id:paymentId,
      status:"authorized",
    }).eq("id",payment.id).eq("user_id",user.id).in("status",["created","authorized"]);
    if(updateError)return NextResponse.json({error:"Could not record payment verification."},{status:500});
    return NextResponse.json({ok:true,kind:"order"});
  }

  if(kind==="subscription"){
    if(!subscriptionId||!verifyRazorpaySubscriptionSignature(subscriptionId,paymentId,signature))
      return NextResponse.json({error:"Invalid payment signature."},{status:400});
    const {data:sub,error}=await supabase.from("subscriptions")
      .select("id,user_id,razorpay_subscription_id,status")
      .eq("user_id",user.id).eq("razorpay_subscription_id",subscriptionId).maybeSingle();
    if(error||!sub)return NextResponse.json({error:"Subscription record not found."},{status:404});
    return NextResponse.json({ok:true,kind:"subscription",status:sub.status});
  }

  return NextResponse.json({error:"Invalid verification kind."},{status:400});
}