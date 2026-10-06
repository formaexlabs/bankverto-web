import {adminClientConfigured,createAdminClient} from '@/lib/supabase/admin';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {razorpayCancelSubscription} from '@/lib/razorpay';

export async function POST(req:Request){
 const s=await createClient(); const {data:{user}}=await s.auth.getUser();
 if(!user) return NextResponse.json({error:'Authentication required'},{status:401});
 const body=await req.json().catch(()=>null) as any;
 const subscriptionId=typeof body?.subscriptionId==='string'?body.subscriptionId:'';
 if(!subscriptionId) return NextResponse.json({error:'subscriptionId is required'},{status:400});
 const {data:sub,error}=await s.from('subscriptions').select('id,user_id,workspace_id,status,razorpay_subscription_id,cancel_at_period_end').eq('id',subscriptionId).eq('user_id',user.id).maybeSingle();
 if(error) return NextResponse.json({error:'Could not load subscription'},{status:500});
 if(!sub) return NextResponse.json({error:'Subscription not found'},{status:404});
 if(!sub.razorpay_subscription_id) return NextResponse.json({error:'This subscription cannot be cancelled online.'},{status:400});
 if(sub.cancel_at_period_end) return NextResponse.json({ok:true,cancelAtPeriodEnd:true});
 if(!adminClientConfigured()) return NextResponse.json({error:'Server billing database configuration is incomplete.'},{status:503});
 const admin=createAdminClient();
 try{ await razorpayCancelSubscription(sub.razorpay_subscription_id); }
 catch{ return NextResponse.json({error:'Could not cancel subscription with payment provider.'},{status:502}); }
 const {error:updateError}=await admin.from('subscriptions').update({cancel_at_period_end:true}).eq('id',sub.id).eq('user_id',user.id);
 if(updateError) return NextResponse.json({error:'Subscription cancelled with Razorpay but local sync failed; webhook will reconcile it.'},{status:202});
 if(sub.workspace_id) await admin.from('audit_logs').insert({workspace_id:sub.workspace_id,actor_id:user.id,action:'subscription_cancel_at_period_end',entity_type:'subscription',entity_id:sub.id,metadata:{}});
 return NextResponse.json({ok:true,cancelAtPeriodEnd:true});
}
