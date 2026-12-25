import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {OPEN_SUBSCRIPTION_STATUSES,isUncompletedCheckout} from '@/lib/checkout-state';

export async function GET(request:Request){
 const s=await createClient(); const {data:{user}}=await s.auth.getUser();
 if(!user) return NextResponse.json({error:'Authentication required'},{status:401});
 const {data:workspaces,error}=await s.rpc('get_user_ca_workspaces');
 if(error) return NextResponse.json({error:'Could not load CA workspaces'},{status:500});
 const requested=requestedCAWorkspace(request); const workspace=requested?(workspaces||[]).find((w:any)=>w.workspace_id===requested):(workspaces||[]).find((w:any)=>w.role==="admin"||w.role==="owner");
 if(!workspace) return NextResponse.json({error:'CA Workspace not found'},{status:404});
 if(!["admin","owner"].includes(workspace.role)) return NextResponse.json({error:'CA Workspace manager access required.'},{status:403});
 const {data:owned}=await s.from('workspaces').select('id').eq('id',workspace.workspace_id).eq('owner_id',user.id).maybeSingle();
 const usage=await s.rpc('get_ca_workspace_usage',{p_workspace_id:workspace.workspace_id});
 if(usage.error) return NextResponse.json({error:'Could not load CA billing usage'},{status:500});
 const subscriptions=await s.from('subscriptions').select('id,status,cancel_at_period_end,razorpay_subscription_id,metadata,current_period_start,current_period_end,billing_plans(code)').eq('workspace_id',workspace.workspace_id).order('created_at',{ascending:false}).limit(20);
 // An upgrade checkout can sit beside the paid plan; keep managing the paid one.
 const rows=subscriptions.data||[];
 const subscription={data:rows.find(row=>OPEN_SUBSCRIPTION_STATUSES.includes(row.status)&&!isUncompletedCheckout(row))??rows[0]??null};
 const unpaid=rows.find(row=>row.status==='created');
 const ledger=await s.from('payg_credit_ledger').select('id,pages_delta,reason,expires_at,created_at,payment_transaction_id').eq('workspace_id',workspace.workspace_id).order('created_at',{ascending:false}).limit(100);
 const payments=await s.from('payment_transactions').select('id,kind,status,amount_inr_paise,currency,razorpay_order_id,razorpay_payment_id,created_at,updated_at,metadata').eq('workspace_id',workspace.workspace_id).order('created_at',{ascending:false}).limit(100);
 const plans=await s.from('billing_plans').select('code,name,billing_interval').eq('family','ca').eq('active',true).not('razorpay_plan_id','is',null).order('sort_order');
 const currentUsage=usage.data?.[0]||null;
 const planLimit=currentUsage?await s.from('billing_plans').select('upload_limit').eq('code',currentUsage.plan_code).maybeSingle():null;
 if(currentUsage&&(!planLimit||planLimit.error||!planLimit.data))
  return NextResponse.json({error:'Could not verify the current workspace plan capacity. Retry shortly.'},{status:503});
 const billingCurrency=subscription.data?.metadata?.billing_price?.currency||'INR';
 const subscriptionInfo=subscription.data?{id:subscription.data.id,status:subscription.data.status,cancel_at_period_end:subscription.data.cancel_at_period_end,razorpay_subscription_id:subscription.data.razorpay_subscription_id,current_period_end:subscription.data.current_period_end??null,plan_code:(Array.isArray(subscription.data.billing_plans)?subscription.data.billing_plans[0]:subscription.data.billing_plans as any)?.code??null}:null;
 return NextResponse.json({workspace:{...workspace,is_owner:Boolean(owned)},plans:plans.data||[],
  usage:currentUsage?{...currentUsage,upload_limit:planLimit?.data?.upload_limit??null}:null,
  subscription:subscription.data?{...subscriptionInfo,billing_currency:billingCurrency}:null,
  pending_checkout:unpaid?{id:unpaid.id}:null,ledger:ledger.data||[],payments:payments.data||[]});
}


