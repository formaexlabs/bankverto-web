import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyRazorpayWebhook } from "@/lib/razorpay";
function adminClient(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error("Supabase server configuration is missing");return createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});}
export async function POST(request:Request){
 const raw=await request.text(),signature=request.headers.get("x-razorpay-signature");
 if(!signature||!verifyRazorpayWebhook(raw,signature))return NextResponse.json({error:"Invalid webhook signature"},{status:401});
 const event=JSON.parse(raw) as {event?:string;payload?:Record<string,any>}; const supabase=adminClient();
 try{
  if(event.event?.startsWith("subscription.")){const entity=event.payload?.subscription?.entity,subscriptionId=entity?.id;if(subscriptionId){const map:Record<string,string>={"subscription.activated":"active","subscription.authenticated":"authenticated","subscription.charged":"active","subscription.pending":"pending","subscription.halted":"halted","subscription.cancelled":"cancelled","subscription.completed":"completed","subscription.expired":"expired"};await supabase.from("subscriptions").update({status:map[event.event]||"pending",razorpay_customer_id:entity.customer_id??null,current_period_start:entity.current_start?new Date(entity.current_start*1000).toISOString():null,current_period_end:entity.current_end?new Date(entity.current_end*1000).toISOString():null,metadata:{razorpay_event:event.event,razorpay_status:entity.status??null}}).eq("razorpay_subscription_id",subscriptionId);}}
  if(["payment.captured","payment.authorized","payment.failed","order.paid"].includes(event.event||"")){const payment=event.payload?.payment?.entity,order=event.payload?.order?.entity,orderId=payment?.order_id||order?.id;if(orderId)await supabase.from("payment_transactions").update({status:event.event==="payment.failed"?"failed":event.event==="payment.authorized"?"authorized":"captured",razorpay_payment_id:payment?.id??null,metadata:{webhook_event:event.event,error:payment?.error_description??null}}).eq("razorpay_order_id",orderId);}
  return NextResponse.json({received:true});
 }catch{return NextResponse.json({error:"Webhook processing failed"},{status:500});}
}