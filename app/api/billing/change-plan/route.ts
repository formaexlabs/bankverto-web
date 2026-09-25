import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {razorpayUpdateSubscription} from "@/lib/razorpay";
export async function POST(request:Request){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const b=await request.json().catch(()=>null) as any;if(typeof b?.planCode!=="string")return NextResponse.json({error:"Invalid plan"},{status:400});
 const {data:target}=await s.from("billing_plans").select("id,code,name,family,billing_interval,razorpay_plan_id,active").eq("code",b.planCode).eq("active",true).single();
 if(!target||target.billing_interval==="custom"||!target.razorpay_plan_id)return NextResponse.json({error:"Target plan is not configured for online subscription."},{status:409});
 const {data:sub}=await s.from("subscriptions").select("id,user_id,workspace_id,plan_id,status,razorpay_subscription_id,billing_plans(code,family)").eq("id",b.subscriptionId||"").eq("user_id",user.id).maybeSingle();
 if(!sub?.razorpay_subscription_id)return NextResponse.json({error:"Subscription not found."},{status:404});
 if(!["active","authenticated","pending"].includes(sub.status))return NextResponse.json({error:"Only an active or pending subscription can be changed."},{status:409});
 const current=(sub.billing_plans as any)?.[0]??sub.billing_plans;
 if(current?.family!==target.family)return NextResponse.json({error:"Personal Finance and CA Workspace subscriptions cannot be switched across products."},{status:409});
 if(sub.plan_id===target.id)return NextResponse.json({error:"You are already on this plan."},{status:409});
 const schedule=b?.scheduleChangeAt==="cycle_end"?"cycle_end":"now";
 try{await razorpayUpdateSubscription(sub.razorpay_subscription_id,{planId:target.razorpay_plan_id,scheduleChangeAt:schedule});}
 catch{return NextResponse.json({error:"Could not change subscription with payment provider."},{status:502});}
 if(schedule==="cycle_end"){
  const {error}=await s.from("subscriptions").update({metadata:{plan_change:"scheduled",scheduled_plan_code:target.code,scheduled_plan_id:target.id,schedule_change_at:schedule}}).eq("id",sub.id).eq("user_id",user.id);
  if(error)return NextResponse.json({error:"Razorpay accepted the scheduled plan change, but local synchronization failed. The webhook will reconcile it."},{status:202});
 }else{
  const {error}=await s.from("subscriptions").update({plan_id:target.id,billing_interval:target.billing_interval,metadata:{plan_change:"immediate",plan_code:target.code,schedule_change_at:schedule}}).eq("id",sub.id).eq("user_id",user.id);
  if(error)return NextResponse.json({error:"Razorpay accepted the plan change, but local synchronization failed. The webhook will reconcile it."},{status:202});
 }
 return NextResponse.json({ok:true,plan:{code:target.code,name:target.name},scheduleChangeAt:schedule});
}