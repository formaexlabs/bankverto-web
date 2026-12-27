import type {BillingPrice} from '@/lib/currencies';
import {liveBillingReadiness} from '@/lib/billing-readiness';
import {billingBridge,billingBridgeConfigured} from '@/lib/billing-bridge';
import {NextResponse} from "next/server";
import {OPEN_SUBSCRIPTION_STATUSES,checkoutState,isExpiredGrant,isUncompletedCheckout,upgradeBlockedMessage} from "@/lib/checkout-state";
import {createClient} from "@/lib/supabase/server";
import {
 createRazorpaySubscription,
 fetchRazorpaySubscription,
 findRazorpaySubscriptionByCheckout,
 razorpayCancelSubscription,
 razorpayKeyId,
 razorpaySubscriptionTotalCount,
 verifyRazorpayPlanPrice,
} from "@/lib/razorpay";

const IDEMPOTENCY_KEY_RE=/^[A-Za-z0-9._:-]{16,128}$/;

export async function POST(request:Request){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});

 const idempotencyKey=request.headers.get("idempotency-key")?.trim()||"";
 if(!IDEMPOTENCY_KEY_RE.test(idempotencyKey))return NextResponse.json({error:"A valid Idempotency-Key header is required."},{status:400});

 const body=await request.json().catch(()=>null) as {planCode?:unknown;workspaceId?:unknown;currency?:unknown;expectedAmountMinor?:unknown}|null;
 if(typeof body?.planCode!=="string")return NextResponse.json({error:"Invalid plan"},{status:400});
 const currency=body.currency===undefined?'INR':body.currency;
 if(typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency))return NextResponse.json({error:'Invalid billing currency.'},{status:400});
 const {data:plan}=await supabase.from("billing_plans").select("id,code,name,family,billing_interval,amount_inr_paise,razorpay_plan_id,active").eq("code",body.planCode).eq("active",true).single();
 if(!plan||plan.billing_interval==="custom")return NextResponse.json({error:"This plan is not configured for online subscription yet."},{status:409});
 if(!plan.razorpay_plan_id)return NextResponse.json({error:"This plan's checkout is being updated — please try again shortly.",code:"plan_checkout_pending"},{status:503});

 let workspaceId:string|null=null;
 if(plan.family==="ca"){
  if(typeof body.workspaceId!=="string")return NextResponse.json({error:"Choose the CA workspace for this subscription."},{status:400});
  const {data:w}=await supabase.from("workspaces").select("id").eq("id",body.workspaceId).eq("owner_id",user.id).eq("workspace_type","ca").maybeSingle();
  if(!w)return NextResponse.json({error:"Workspace not found or owner access required."},{status:404});
  workspaceId=w.id;
 }
 if(!liveBillingReadiness().ready)return NextResponse.json({error:'Live checkout is temporarily unavailable.',code:'billing_configuration_pending'},{status:503});
 if(!billingBridgeConfigured())return NextResponse.json({error:"Trusted billing bridge configuration is incomplete."},{status:503});

 let price:BillingPrice&{product_code?:string;product_id?:string}={currency:'INR',amount_minor:plan.amount_inr_paise,provider_plan_id:plan.razorpay_plan_id};
 let existingQuery=supabase.from("subscriptions")
  .select("id,status,razorpay_subscription_id,plan_id,metadata,created_at,current_period_start,current_period_end,cancel_at_period_end,billing_plans(code,name)")
  .eq("user_id",user.id)
  .in("status",OPEN_SUBSCRIPTION_STATUSES);
 existingQuery=workspaceId?existingQuery.eq("workspace_id",workspaceId):existingQuery.is("workspace_id",null);
 const {data:openRows}=await existingQuery.order("created_at",{ascending:false});
 // An expired complimentary grant is closed by reserve_subscription below.
 const open=(openRows||[]).filter(row=>!isExpiredGrant(row));
 const keyOf=(row:{metadata?:Record<string,unknown>|null})=>typeof row.metadata?.checkout_key==="string"?row.metadata.checkout_key:"";
 const unfinished=open.filter(isUncompletedCheckout);
 const committed=open.find(row=>!isUncompletedCheckout(row));
 const sameKey=open.find(row=>keyOf(row)===idempotencyKey);
 if(sameKey&&sameKey.plan_id!==plan.id)return NextResponse.json({error:"This checkout key belongs to a different plan."},{status:409});
 if(!sameKey&&committed){
  const held=(Array.isArray(committed.billing_plans)?committed.billing_plans[0]:committed.billing_plans) as {code?:string;name?:string}|null|undefined;
  const blocked=upgradeBlockedMessage(committed,held,plan);
  if(blocked)return NextResponse.json({error:blocked,code:'existing_subscription',state:checkoutState(committed)},{status:409});
 }
 // A refreshed tab has a new browser key. Reuse an unpaid checkout owned by
 // this account for the same plan and price instead of replacing it.
 const existing=sameKey??unfinished.find(row=>row.status==='created'&&row.plan_id===plan.id
  &&(row.metadata?.billing_price?.currency||'INR')===currency
  &&(body.expectedAmountMinor===undefined||body.expectedAmountMinor===(row.metadata?.billing_price?.amount_minor??plan.amount_inr_paise)));

 if(existing){
  const savedPrice=existing.metadata?.billing_price;
  if((savedPrice?.currency||'INR')!==currency)return NextResponse.json({error:'This saved checkout uses another currency. Manage it in Billing before starting again.'},{status:409});
  if(savedPrice)price=savedPrice;
  if(body.expectedAmountMinor!==undefined&&body.expectedAmountMinor!==price.amount_minor)return NextResponse.json({error:'The saved checkout has a different price. Check Billing before continuing.'},{status:409});
  const existingKey=keyOf(existing);
  if(existing.razorpay_subscription_id){
   try{return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(existing.razorpay_subscription_id),localSubscriptionId:existing.id,plan:{code:plan.code,name:plan.name,family:plan.family},billingPrice:{currency:price.currency,amount_minor:price.amount_minor},idempotent:true});}
   catch{return NextResponse.json({error:"Payment provider configuration is incomplete."},{status:503});}
  }
  for(let poll=0;poll<3;poll++){
   await new Promise(resolve=>setTimeout(resolve,350));
   const {data:refreshed}=await supabase.from("subscriptions").select("razorpay_subscription_id").eq("id",existing.id).maybeSingle();
   if(refreshed?.razorpay_subscription_id){
    try{return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(refreshed.razorpay_subscription_id),localSubscriptionId:existing.id,plan:{code:plan.code,name:plan.name,family:plan.family},billingPrice:{currency:price.currency,amount_minor:price.amount_minor},idempotent:true});}
    catch{return NextResponse.json({error:"Payment provider configuration is incomplete."},{status:503});}
   }
  }
  try{
   const recovered=await findRazorpaySubscriptionByCheckout({planId:price.provider_plan_id!,checkoutKey:existingKey||idempotencyKey,userId:user.id,workspaceId});
   if(recovered?.id){
    await billingBridge({
     action:"set_subscription_provider",actor_id:user.id,subscription_id:existing.id,provider_id:String(recovered.id),
     metadata:{source:"checkout",checkout_key:existingKey||idempotencyKey,provider_setup:"recovered"},
    });
    return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(recovered.id),localSubscriptionId:existing.id,plan:{code:plan.code,name:plan.name,family:plan.family},billingPrice:{currency:price.currency,amount_minor:price.amount_minor},idempotent:true,recovered:true});
   }
  }catch{
   return NextResponse.json({error:"Checkout reconciliation could not reach the payment provider. Retry this same checkout later.",code:"checkout_reconciliation_pending"},{status:503});
  }
  return NextResponse.json({error:"We are checking your earlier checkout. Return to the same checkout later to avoid a second payment request.",code:"checkout_reconciliation_pending"},{status:409});
 }

 if(currency!=='INR'){
  try{
   price=await billingBridge({action:'resolve_price',actor_id:user.id,plan_id:plan.id,currency});
   await verifyRazorpayPlanPrice({planId:price.provider_plan_id!,currency:price.currency,amountMinor:price.amount_minor,period:plan.billing_interval});
  }
  catch{return NextResponse.json({error:'This plan is not available in that currency. Choose an available billing currency.'},{status:409});}
 }
 if(body.expectedAmountMinor!==undefined&&body.expectedAmountMinor!==price.amount_minor)return NextResponse.json({error:'The price changed. Refresh pricing before continuing.'},{status:409});
 let totalCount:number;
 try{totalCount=razorpaySubscriptionTotalCount(plan.billing_interval);}
 catch{return NextResponse.json({error:"Recurring billing duration is not configured for this billing interval."},{status:503});}

 // Replace abandoned checkouts only once the new one is known to be valid.
 for(const stale of unfinished){
  const providerId=stale.razorpay_subscription_id;
  let released=!providerId;
  if(providerId){
   try{
    const remote=await fetchRazorpaySubscription(String(providerId));
    if(Number(remote?.paid_count)>0||['active','completed'].includes(remote?.status)){
     return NextResponse.json({error:"Your earlier payment already went through. Open Billing and use Sync recent payment.",code:"payment_confirming"},{status:409});
    }
    if(!['cancelled','expired'].includes(remote?.status))await razorpayCancelSubscription(String(providerId),{atCycleEnd:false});
    released=true;
   }catch(err){
    console.error("billing_stale_checkout_cancel_failed",{
     stage:"supersede_remote_cancel",
     subscriptionId:stale.id,
     providerId:String(providerId),
     userId:user.id,
     workspaceId,
     error:err instanceof Error?err.message.slice(0,160):"unknown_error",
    });
   }
  }
  try{
   await billingBridge({action:"supersede_checkout",actor_id:user.id,subscription_id:stale.id,...(released?{}:{metadata:{provider_cancel:"required"}})});
  }catch{
   return NextResponse.json({error:"Your earlier checkout just changed. Refresh the page and try again."},{status:409});
  }
 }

 const metadata={source:"checkout",checkout_key:idempotencyKey,provider_setup:"creating",total_count:totalCount,...(currency!=='INR'?{billing_price:price}:{})};
 let localId:string;
 try{
  const claim=await billingBridge<{subscription_id:string;provider_id?:string|null;idempotent?:boolean}>({
   action:"reserve_subscription",actor_id:user.id,plan_id:plan.id,...(currency!=='INR'?{currency}:{}),
   ...(workspaceId?{workspace_id:workspaceId}:{}),metadata,
  });
  localId=claim.subscription_id;
  if(claim.idempotent){
   let resolvedProviderId=claim.provider_id??null;
   for(let poll=0;poll<4&&!resolvedProviderId;poll++){
    await new Promise(resolve=>setTimeout(resolve,350));
    const {data:refreshed}=await supabase.from("subscriptions").select("razorpay_subscription_id").eq("id",localId).maybeSingle();
    if(refreshed?.razorpay_subscription_id)resolvedProviderId=String(refreshed.razorpay_subscription_id);
   }
   if(resolvedProviderId){
    try{return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:resolvedProviderId,localSubscriptionId:localId,plan:{code:plan.code,name:plan.name,family:plan.family},billingPrice:{currency:price.currency,amount_minor:price.amount_minor},idempotent:true});}
    catch{return NextResponse.json({error:"Payment provider configuration is incomplete."},{status:503});}
   }
   try{
    const recovered=await findRazorpaySubscriptionByCheckout({planId:price.provider_plan_id!,checkoutKey:idempotencyKey,userId:user.id,workspaceId});
    if(recovered?.id){
     await billingBridge({
      action:"set_subscription_provider",actor_id:user.id,subscription_id:localId,provider_id:String(recovered.id),
      metadata:{source:"checkout",checkout_key:idempotencyKey,provider_setup:"recovered"},
     });
     return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(recovered.id),localSubscriptionId:localId,plan:{code:plan.code,name:plan.name,family:plan.family},billingPrice:{currency:price.currency,amount_minor:price.amount_minor},idempotent:true,recovered:true});
    }
   }catch(err){
    console.error("billing_idempotent_recovery_failed",{
     stage:"idempotent_provider_recovery",
     localSubscriptionId:localId,
     userId:user.id,
     workspaceId,
     error:err instanceof Error?err.message.slice(0,160):"unknown_error",
    });
   }
   return NextResponse.json({error:"We are checking your earlier checkout. Return to the same checkout later to avoid a second payment request.",code:"checkout_reconciliation_pending"},{status:409});
  }
 }catch{
  return NextResponse.json({error:committed
   ?"We couldn't start the upgrade checkout. Your current plan is unchanged; try again shortly."
   :"A subscription checkout was created concurrently. Retry the same checkout before starting another."},{status:409});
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
  payload=await createRazorpaySubscription({planId:price.provider_plan_id!,notes,totalCount});
 }catch{
  try{
   payload=await findRazorpaySubscriptionByCheckout({planId:price.provider_plan_id!,checkoutKey:idempotencyKey,userId:user.id,workspaceId});
  }catch(err){
   console.error("billing_checkout_recovery_lookup_failed",{
    stage:"create_recovery_lookup",
    localSubscriptionId:localId,
    userId:user.id,
    workspaceId,
    error:err instanceof Error?err.message.slice(0,160):"unknown_error",
   });
  }
  if(!payload?.id){
   try{await billingBridge({action:"set_subscription_provider",actor_id:user.id,subscription_id:localId,metadata:{provider_setup:"reconciliation_pending"}})}catch(bridgeErr){
    console.error("billing_reconciliation_state_update_failed",{
     stage:"mark_reconciliation_pending_after_create_error",
     localSubscriptionId:localId,
     userId:user.id,
     workspaceId,
     error:bridgeErr instanceof Error?bridgeErr.message.slice(0,160):"unknown_error",
    });
   }
   return NextResponse.json({error:"Payment setup did not finish. Your checkout is saved; try the same checkout again later.",code:"checkout_reconciliation_pending"},{status:502});
  }
 }

 if(!payload?.id){
  try{await billingBridge({action:"set_subscription_provider",actor_id:user.id,subscription_id:localId,metadata:{provider_setup:"reconciliation_pending"}})}catch(bridgeErr){
   console.error("billing_reconciliation_state_update_failed",{
    stage:"mark_reconciliation_pending_incomplete_payload",
    localSubscriptionId:localId,
    userId:user.id,
    workspaceId,
    error:bridgeErr instanceof Error?bridgeErr.message.slice(0,160):"unknown_error",
   });
  }
  return NextResponse.json({error:"Payment-provider setup returned an incomplete response. Retry the same checkout later.",code:"checkout_reconciliation_pending"},{status:502});
 }

 try{
  await billingBridge({
   action:"set_subscription_provider",actor_id:user.id,subscription_id:localId,provider_id:String(payload.id),
   metadata:{provider_setup:"created"},
  });
 }catch{
  return NextResponse.json({error:"Subscription was created with the payment provider but local synchronization is pending. Retry the same checkout.",code:"checkout_reconciliation_pending"},{status:503});
 }

 try{
  return NextResponse.json({keyId:razorpayKeyId(),subscriptionId:String(payload.id),localSubscriptionId:localId,plan:{code:plan.code,name:plan.name,family:plan.family},billingPrice:{currency:price.currency,amount_minor:price.amount_minor}});
 }catch{
  try{await razorpayCancelSubscription(String(payload.id));}catch(cancelErr){
   console.error("CRITICAL billing_subscription_rollback_failed",{
    stage:"rollback_cancel_after_key_error",
    localSubscriptionId:localId,
    providerId:String(payload.id),
    userId:user.id,
    workspaceId,
    error:cancelErr instanceof Error?cancelErr.message.slice(0,160):"unknown_error",
   });
  }
  return NextResponse.json({error:"Payment provider configuration is incomplete."},{status:503});
 }
}

