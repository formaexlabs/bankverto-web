import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {OPEN_SUBSCRIPTION_STATUSES,checkoutState,isExpiredGrant} from '@/lib/checkout-state';
import UpgradeClient,{type HeldSubscription} from './UpgradeClient';

export default async function PersonalUpgradePage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 const [entitlements,open]=await Promise.all([
  supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id}),
  supabase.from('subscriptions').select('status,razorpay_subscription_id,current_period_end,cancel_at_period_end,metadata,billing_plans(code,name)')
   .eq('user_id',user.id).is('workspace_id',null).in('status',OPEN_SUBSCRIPTION_STATUSES).order('created_at',{ascending:false}).limit(1).maybeSingle(),
 ]);
 // If either read fails the cards stay usable and the checkout route still enforces the rule.
 let held:HeldSubscription|null=null;
 const row=open.data;
 if(row&&!isExpiredGrant(row)){
  const plan=(Array.isArray(row.billing_plans)?row.billing_plans[0]:row.billing_plans) as {code?:string;name?:string}|null;
  held={state:checkoutState(row),planCode:plan?.code||'',planName:plan?.name||'another plan',periodEnd:row.current_period_end};
 }
 return <UpgradeClient currentCode={entitlements.data?.[0]?.plan_code??null} held={held}/>;
}
