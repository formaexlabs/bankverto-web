import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {OPEN_SUBSCRIPTION_STATUSES,checkoutState,isExpiredGrant,isUncompletedCheckout} from '@/lib/checkout-state';
import UpgradeClient,{type HeldSubscription} from './UpgradeClient';

export default async function PersonalUpgradePage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 const [entitlements,open]=await Promise.all([
  supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id}),
  supabase.from('subscriptions').select('status,razorpay_subscription_id,current_period_start,current_period_end,cancel_at_period_end,metadata,billing_plans(code,name)')
   .eq('user_id',user.id).is('workspace_id',null).in('status',OPEN_SUBSCRIPTION_STATUSES).order('created_at',{ascending:false}),
 ]);
 // If either read fails the cards stay usable and the checkout route still enforces the rules.
 const rows=(open.data||[]).filter(row=>!isExpiredGrant(row));
 const planOf=(row:(typeof rows)[number])=>(Array.isArray(row.billing_plans)?row.billing_plans[0]:row.billing_plans) as {code?:string;name?:string}|null;
 const paid=rows.find(row=>!isUncompletedCheckout(row));
 const unpaid=rows.find(row=>row.status==='created');
 const held:HeldSubscription|null=paid
  ?{state:checkoutState(paid),planCode:planOf(paid)?.code||'',planName:planOf(paid)?.name||'another plan',periodEnd:paid.current_period_end}
  :null;
 return <UpgradeClient currentCode={entitlements.data?.[0]?.plan_code??null} held={held} resumeCode={unpaid?planOf(unpaid)?.code??null:null}/>;
}
