import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createRazorpaySubscription, razorpayCancelSubscription, razorpayKeyId } from "@/lib/razorpay";

export async function POST(request:Request){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const body=await request.json().catch(()=>null) as {planCode?:unknown}|null;
 if(typeof body?.planCode!=="string")return NextResponse.json({error:"Invalid plan"},{status:400});
 const {data:plan}=await supabase.from("billing_plans").select("id,code,name,family,billing_interval,amount_inr_paise,razorpay_plan_id,active").eq("code",body.planCode).eq("active",true).single();
 if(!plan||plan.billing_interval==="custom"||!plan.razorpay_plan_id)return NextResponse.json({error:"This plan is not configured for online subscription yet."},{status:409});
 const {data:existing}=await supabase.from("subscriptions").select("id,status,razorpay_subscription_id").eq("user_id",user.id).eq("plan_id",plan.id).in("status",["created","authenticated","active","pending"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
 if(existing?.razorpay_subscription_id)return NextResponse.json({error:"You already have an active or pending subscription for this plan."},{status:409});
 let workspaceId:string|null=null;
 if(plan.family==="ca"){
  const {data:caWorkspace}=await supabase.from("workspaces").select("id").eq("owner_id",user.id).eq("workspace_type","ca").order("created_at",{ascending:true}).limit(1).maybeSingle();
  if(caWorkspace)workspaceId=caWorkspace.id;
  else{
   const {data:createdWorkspace,error:workspaceError}=await supabase.from("workspaces").insert({name:"CA Workspace",owner_id:user.id,workspace_type:"ca"}).select("id").single();
   if(workspaceError||!createdWorkspace)return NextResponse.json({error:"Could not create CA workspace"},{status:500});
   workspaceId=createdWorkspace.id;
   const {error:memberError}=await supabase.from("workspace_members").insert({workspace_id:workspaceId,user_id:user.id,role:"owner"});
   if(memberError)return NextResponse.json({error:"Could not initialize CA workspace"},{status:500});
  }
 }
 let payload:any;
 try{payload=await createRazorpaySubscription({planId:plan.razorpay_plan_id,notes:{bankverto_user_id:user.id,bankverto_plan_code:plan.code,bankverto_family:plan.family,bankverto_workspace_id:workspaceId||""}});}
 catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Could not create Razorpay subscription."},{status:502});}
 const {data:local,error}=await supabase.from("subscriptions").insert({user_id:user.id,workspace_id:workspaceId,plan_id:plan.id,billing_interval:plan.billing_interval,status:"created",razorpay_subscription_id:String(payload.id),metadata:{source:"checkout"}}).select("id").single();
 if(error||!local){
  try{await razorpayCancelSubscription(String(payload.id));}catch{}
  if(error?.code==="23505")return NextResponse.json({error:"A subscription was created while another checkout was starting. Please refresh and use the existing subscription."},{status:409});
  return NextResponse.json({error:"Could not create local subscription record."},{status:500});
 }
 return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(payload.id),localSubscriptionId:local.id,plan:{code:plan.code,name:plan.name,family:plan.family}});
}