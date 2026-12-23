/**
 * What an open subscription row means for starting another checkout.
 * A user may hold only one open row per scope (subscriptions_one_personal_open / _ca_open),
 * so every one of these states blocks a second checkout except an expired complimentary grant.
 */
export const OPEN_SUBSCRIPTION_STATUSES=['created','authenticated','active','pending','halted','paused'];

export type OpenSubscription={
 status:string;
 razorpay_subscription_id?:string|null;
 current_period_end?:string|null;
 cancel_at_period_end?:boolean|null;
 metadata?:Record<string,unknown>|null;
};

export type CheckoutState='pending_checkout'|'active'|'ending'|'granted'|'payment_issue';

const isGrant=(sub:OpenSubscription)=>!sub.razorpay_subscription_id&&sub.metadata?.grant_type==='admin_complimentary';

/** Nothing flips an admin grant's status when its term ends, so the row must be ignored (and closed) by date. */
export function isExpiredGrant(sub:OpenSubscription,now=Date.now()){
 return isGrant(sub)&&Boolean(sub.current_period_end)&&Date.parse(sub.current_period_end!)<=now;
}

export function checkoutState(sub:OpenSubscription):CheckoutState{
 if(sub.status==='created')return 'pending_checkout';
 if(sub.status==='halted'||sub.status==='paused'||sub.status==='pending')return 'payment_issue';
 if(isGrant(sub))return 'granted';
 return sub.cancel_at_period_end?'ending':'active';
}

export function blockedCheckoutMessage(state:CheckoutState,planName:string,periodEnd?:string|null){
 const until=periodEnd?` until ${new Date(periodEnd).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})}`:'';
 switch(state){
  case 'pending_checkout':return `You have an unfinished checkout for ${planName}. Resume it, or cancel it in Billing before choosing another plan.`;
  case 'active':return `You already subscribe to ${planName}. To switch plans, use Change plan in Billing.`;
  case 'ending':return `Your ${planName} renewal is cancelled and access continues${until}. You can start a new plan after it ends.`;
  case 'granted':return `You have complimentary ${planName} access${until}. Paid checkout opens when it ends.`;
  case 'payment_issue':return `Your ${planName} subscription has a payment problem or is paused. Resolve it from Billing before starting another.`;
 }
}
