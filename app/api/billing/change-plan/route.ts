import {adminClientConfigured,createAdminClient} from '@/lib/supabase/admin';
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
 if(!adminClientConfigured())return NextResponse.json({error:"Server billing database configuration is incomplete."},{status:503});
 const admin=createAdminClient();
 const schedule=b?.scheduleChangeAt==="cycle_end"?"cycle_end":"now";
 let provider:any;
 try{provider=await razorpayUpdateSubscription(sub.razorpay_subscription_id,{planId:target.razorpay_plan_id,scheduleChangeAt:schedule});}
 catch{return NextResponse.json({error:"Could not change subscription with payment provider."},{status:502});}
 if(!provider?.id||String(provider.id)!==String(sub.razorpay_subscription_id))return NextResponse.json({error:"Payment provider returned an invalid subscription response."},{status:502});
 const immediate=schedule==="now";
 if(immediate&&String(provider.plan_id||"")!==String(target.razorpay_plan_id))return NextResponse.json({error:"Payment provider did not confirm the requested plan change."},{status:502});
 const patch=immediate?{
  plan_id:target.id,
  billing_interval:target.billing_interval,
  metadata:{plan_change:"provider_confirmed",scheduled_plan_code:null,scheduled_plan_id:null,schedule_change_at:"now"},
 }:{
  metadata:{plan_change:"awaiting_provider_confirmation",scheduled_plan_code:target.code,scheduled_plan_id:target.id,schedule_change_at:"cycle_end"},
 };
 const {error}=await admin.from('subscriptions').update(patch).eq("id",sub.id).eq("user_id",user.id);
 if(error)return NextResponse.json({error:"The payment provider accepted the change. Synchronization is pending."},{status:202});
 return NextResponse.json({ok:true,plan:{code:target.code,name:target.name},scheduleChangeAt:schedule,providerConfirmed:immediate});
}