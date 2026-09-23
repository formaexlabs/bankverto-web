import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createRazorpayOrder, razorpayKeyId } from "@/lib/razorpay";

export async function POST(request:Request){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const body=await request.json().catch(()=>null) as {packCode?:unknown}|null;
 if(typeof body?.packCode!=="string")return NextResponse.json({error:"Invalid pack"},{status:400});
 const {data:pack}=await supabase.from("payg_packs").select("id,code,name,pages,amount_inr_paise,active").eq("code",body.packCode).eq("active",true).single();
 if(!pack)return NextResponse.json({error:"Pack not found"},{status:404});
 const {data:workspace}=await supabase.from("workspaces").select("id").eq("owner_id",user.id).limit(1).single();
 const order=await createRazorpayOrder({amountPaise:pack.amount_inr_paise,receipt:`bv_${Date.now()}_${user.id.slice(0,8)}`,notes:{bankverto_user_id:user.id,bankverto_pack_code:pack.code}});
 const {data:payment,error}=await supabase.from("payment_transactions").insert({user_id:user.id,workspace_id:workspace?.id??null,kind:"payg",status:"created",amount_inr_paise:pack.amount_inr_paise,currency:"INR",razorpay_order_id:String(order.id),metadata:{pack_code:pack.code,pages:pack.pages}}).select("id").single();
 if(error||!payment)return NextResponse.json({error:"Could not create payment record"},{status:500});
 return NextResponse.json({keyId:razorpayKeyId(),orderId:String(order.id),paymentTransactionId:payment.id,pack:{code:pack.code,name:pack.name,pages:pack.pages,amountPaise:pack.amount_inr_paise}});
}