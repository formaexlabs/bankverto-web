import {adminClientConfigured,createAdminClient} from '@/lib/supabase/admin';
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {
 createRazorpaySubscription,
 findRazorpaySubscriptionByCheckout,
 razorpayCancelSubscription,
 razorpayKeyId,
 razorpaySubscriptionTotalCount,
} from "@/lib/razorpay";

const IDEMPOTENCY_KEY_RE=/^[A-Za-z0-9._:-]{16,128}$/;

export async function POST(request:Request){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});

 const idempotencyKey=request.headers.get("idempotency-key")?.trim()||"";
 if(!IDEMPOTENCY_KEY_RE.test(idempotencyKey))return NextResponse.json({error:"A valid Idempotency-Key header is required."},{status:400});

 const body=await request.json().catch(()=>null) as {planCode?:unknown;workspaceId?:unknown}|null;
 if(typeof body?.planCode!=="string")return NextResponse.json({error:"Invalid plan"},{status:400});
 const {data:plan}=await supabase.from("billing_plans").select("id,code,name,family,billing_interval,amount_inr_paise,razorpay_plan_id,active").eq("code",body.planCode).eq("active",true).single();
 if(!plan||plan.billing_interval==="custom"||!plan.razorpay_plan_id)return NextResponse.json({error:"This plan is not configured for online subscription yet."},{status:409});

 let workspaceId:string|null=null;
 if(plan.family==="ca"){
  if(typeof body.workspaceId!=="string")return NextResponse.json({error:"Choose the CA workspace for this subscription."},{status:400});
  const {data:w}=await supabase.from("workspaces").select("id").eq("id",body.workspaceId).eq("owner_id",user.id).eq("workspace_type","ca").maybeSingle();
  if(!w)return NextResponse.json({error:"Workspace not found or owner access required."},{status:404});
  workspaceId=w.id;
 }
 if(!adminClientConfigured())return NextResponse.json({error:"Server billing database configuration is incomplete."},{status:503});
 const admin=createAdminClient();

 let existingQuery=supabase.from("subscriptions")
  .select("id,status,razorpay_subscription_id,plan_id,metadata,created_at")
  .eq("user_id",user.id)
  .in("status",["created","authenticated","active","pending","halted","paused"]);
 existingQuery=workspaceId?existingQuery.eq("workspace_id",workspaceId):existingQuery.is("workspace_id",null);
 const {data:existing}=await existingQuery.order("created_at",{ascending:false}).limit(1).maybeSingle();

 if(existing){
  const existingKey=typeof existing.metadata?.checkout_key==="string"?existing.metadata.checkout_key:"";
  if(existingKey!==idempotencyKey)return NextResponse.json({error:"Manage the existing subscription in Billing before starting another."},{status:409});
  if(existing.plan_id!==plan.id)return NextResponse.json({error:"This checkout key belongs to a different plan."},{status:409});
  if(existing.razorpay_subscription_id){
   try{return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(existing.razorpay_subscription_id),localSubscriptionId:existing.id,plan:{code:plan.code,name:plan.name,family:plan.family},idempotent:true});}
   catch{return NextResponse.json({error:"Payment provider configuration is incomplete."},{status:503});}
  }
  try{
   const recovered=await findRazorpaySubscriptionByCheckout({planId:plan.razorpay_plan_id,checkoutKey:idempotencyKey,userId:user.id,workspaceId});
   if(recovered?.id){
    const {error:updateError}=await admin.from("subscriptions").update({
     razorpay_subscription_id:String(recovered.id),
     metadata:{...(existing.metadata||{}),source:"checkout",checkout_key:idempotencyKey,provider_setup:"recovered"},
    }).eq("id",existing.id).eq("user_id",user.id);
    if(updateError)return NextResponse.json({error:"Checkout was found with the payment provider, but local synchronization is still pending."},{status:503});
    return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(recovered.id),localSubscriptionId:existing.id,plan:{code:plan.code,name:plan.name,family:plan.family},idempotent:true,recovered:true});
   }
  }catch{
   return NextResponse.json({error:"Checkout reconciliation could not reach the payment provider. Retry this same checkout later.",code:"checkout_reconciliation_pending"},{status:503});
  }
  return NextResponse.json({error:"We are checking your earlier checkout. Return to the same checkout later to avoid a second payment request.",code:"checkout_reconciliation_pending"},{status:409});
 }

 let totalCount:number;
 try{totalCount=razorpaySubscriptionTotalCount(plan.billing_interval);}
 catch{return NextResponse.json({error:"Recurring billing duration is not configured for this billing interval."},{status:503});}

 const metadata={source:"checkout",checkout_key:idempotencyKey,provider_setup:"creating",total_count:totalCount};
 const {data:local,error:claimError}=await admin.from("subscriptions").insert({
  user_id:user.id,workspace_id:workspaceId,plan_id:plan.id,billing_interval:plan.billing_interval,status:"created",metadata,
 }).select("id").single();
 if(claimError||!local){
  if(claimError?.code==="23505")return NextResponse.json({error:"A subscription checkout was created concurrently. Retry the same checkout before starting another."},{status:409});
  return NextResponse.json({error:"Could not reserve this subscription checkout."},{status:500});
 }

 const notes={
  bankverto_user_id:user.id,
  bankverto_plan_code:plan.code,
  bankverto_family:plan.family,
  bankverto_workspace_id:workspaceId||"",
  bankverto_checkout_key:idempotencyKey,
 };
 let payload:any=null;
 try{
  payload=await createRazorpaySubscription({planId:plan.razorpay_plan_id,notes,totalCount});
 }catch{
  try{
   payload=await findRazorpaySubscriptionByCheckout({planId:plan.razorpay_plan_id,checkoutKey:idempotencyKey,userId:user.id,workspaceId});
  }catch{}
  if(!payload?.id){
   await admin.from("subscriptions").update({metadata:{...metadata,provider_setup:"reconciliation_pending"}}).eq("id",local.id).eq("user_id",user.id);
   return NextResponse.json({error:"Payment setup did not finish. Your checkout is saved; try the same checkout again later.",code:"checkout_reconciliation_pending"},{status:502});
  }
 }

 if(!payload?.id){
  await admin.from("subscriptions").update({metadata:{...metadata,provider_setup:"reconciliation_pending"}}).eq("id",local.id).eq("user_id",user.id);
  return NextResponse.json({error:"Payment-provider setup returned an incomplete response. Retry the same checkout later.",code:"checkout_reconciliation_pending"},{status:502});
 }

 const {error:updateError}=await admin.from("subscriptions").update({
  razorpay_subscription_id:String(payload.id),
  metadata:{...metadata,provider_setup:"created"},
 }).eq("id",local.id).eq("user_id",user.id);
 if(updateError){
  // The provider subscription carries the checkout key in notes. A same-key retry can recover it
  // without creating a second recurring mandate.
  return NextResponse.json({error:"Subscription was created with the payment provider but local synchronization is pending. Retry the same checkout.",code:"checkout_reconciliation_pending"},{status:503});
 }

 try{
  return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(payload.id),localSubscriptionId:local.id,plan:{code:plan.code,name:plan.name,family:plan.family}});
 }catch{
  try{await razorpayCancelSubscription(String(payload.id));}catch{}
  return NextResponse.json({error:"Payment provider configuration is incomplete."},{status:503});
 }
}

