import {billingBridge,billingBridgeConfigured} from '@/lib/billing-bridge';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {fetchRazorpaySubscription,razorpayCancelSubscription} from '@/lib/razorpay';

export async function POST(req:Request){
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)return NextResponse.json({error:'Authentication required'},{status:401});
 const body=await req.json().catch(()=>null) as any;
 const subscriptionId=typeof body?.subscriptionId==='string'?body.subscriptionId:'';
 if(!subscriptionId)return NextResponse.json({error:'subscriptionId is required'},{status:400});
 const {data:sub,error}=await s.from('subscriptions').select('id,user_id,workspace_id,status,razorpay_subscription_id,cancel_at_period_end').eq('id',subscriptionId).eq('user_id',user.id).maybeSingle();
 if(error)return NextResponse.json({error:'Could not load subscription'},{status:500});
 if(!sub)return NextResponse.json({error:'Subscription not found'},{status:404});
 // An unpaid checkout has no billing cycle: close it now so another plan can be chosen.
 if(sub.status==='created'){
  if(!billingBridgeConfigured())return NextResponse.json({error:'Trusted billing bridge configuration is incomplete.'},{status:503});
  if(sub.razorpay_subscription_id){
   try{
    const provider=await fetchRazorpaySubscription(sub.razorpay_subscription_id);
    const state=String(provider?.status||'');
    if(state==='created')await razorpayCancelSubscription(sub.razorpay_subscription_id,{atCycleEnd:false});
    else if(state!=='cancelled'&&state!=='expired')return NextResponse.json({error:'A payment has already started on this checkout. Use Sync recent payment in Billing instead of cancelling it.'},{status:409});
   }catch{return NextResponse.json({error:'Could not cancel the checkout with the payment provider. Please retry.'},{status:502});}
  }
  try{await billingBridge({action:'cancel_pending_checkout',actor_id:user.id,subscription_id:sub.id});}
  catch{return NextResponse.json({error:'BankVerto could not close this checkout. Refresh Billing and retry.'},{status:503});}
  return NextResponse.json({ok:true,checkoutCancelled:true});
 }
 if(!sub.razorpay_subscription_id)return NextResponse.json({error:'This subscription cannot be cancelled online.'},{status:400});
 if(sub.cancel_at_period_end)return NextResponse.json({ok:true,cancelAtPeriodEnd:true});
 if(!billingBridgeConfigured())return NextResponse.json({error:'Trusted billing bridge configuration is incomplete.'},{status:503});
 try{await razorpayCancelSubscription(sub.razorpay_subscription_id);}
 catch{return NextResponse.json({error:'Could not cancel subscription with payment provider.'},{status:502});}
 try{
  await billingBridge({action:'cancel_subscription',actor_id:user.id,subscription_id:sub.id});
 }catch{
  return NextResponse.json({error:'Subscription cancelled with Razorpay but local sync failed; webhook will reconcile it.'},{status:202});
 }
 return NextResponse.json({ok:true,cancelAtPeriodEnd:true});
}
