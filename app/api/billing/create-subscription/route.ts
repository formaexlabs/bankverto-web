import {createAdminClient} from '@/lib/supabase/admin';
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createRazorpaySubscription, razorpayCancelSubscription, razorpayKeyId } from "@/lib/razorpay";

export async function POST(request:Request){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 const body=await request.json().catch(()=>null) as {planCode?:unknown;workspaceId?:unknown}|null;
 if(typeof body?.planCode!=="string")return NextResponse.json({error:"Invalid plan"},{status:400});
 const {data:plan}=await supabase.from("billing_plans").select("id,code,name,family,billing_interval,amount_inr_paise,razorpay_plan_id,active").eq("code",body.planCode).eq("active",true).single();
 if(!plan||plan.billing_interval==="custom"||!plan.razorpay_plan_id)return NextResponse.json({error:"This plan is not configured for online subscription yet."},{status:409});
 let workspaceId:string|null=null;
 if(plan.family==='ca'){
  if(typeof body.workspaceId!=='string')return NextResponse.json({error:'Choose the CA workspace for this subscription.'},{status:400});
  const {data:w}=await supabase.from('workspaces').select('id').eq('id',body.workspaceId).eq('owner_id',user.id).eq('workspace_type','ca').maybeSingle();
  if(!w)return NextResponse.json({error:'Workspace not found or owner access required.'},{status:404});workspaceId=w.id;
 }
 let existingQuery=supabase.from('subscriptions').select('id').eq('user_id',user.id).in('status',['created','authenticated','active','pending','halted']);
 existingQuery=workspaceId?existingQuery.eq('workspace_id',workspaceId):existingQuery.is('workspace_id',null);
 const {data:existing}=await existingQuery.limit(1).maybeSingle();
 if(existing)return NextResponse.json({error:'Manage the existing subscription in Billing before starting another.'},{status:409});
 let payload:any;
 try{payload=await createRazorpaySubscription({planId:plan.razorpay_plan_id,notes:{bankverto_user_id:user.id,bankverto_plan_code:plan.code,bankverto_family:plan.family,bankverto_workspace_id:workspaceId||""}});}
 catch{return NextResponse.json({error:"Could not create subscription with payment provider."},{status:502});}
 const {data:local,error}=await createAdminClient().from('subscriptions').insert({user_id:user.id,workspace_id:workspaceId,plan_id:plan.id,billing_interval:plan.billing_interval,status:"created",razorpay_subscription_id:String(payload.id),metadata:{source:"checkout"}}).select("id").single();
 if(error||!local){
  try{await razorpayCancelSubscription(String(payload.id));}catch{}
  if(error?.code==="23505")return NextResponse.json({error:"A subscription was created while another checkout was starting. Please refresh and use the existing subscription."},{status:409});
  return NextResponse.json({error:"Could not create local subscription record."},{status:500});
 }
 return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(payload.id),localSubscriptionId:local.id,plan:{code:plan.code,name:plan.name,family:plan.family}});
}