/**
 * What an open subscription row means for starting another checkout.
 * A scope (personal user, or CA workspace) holds at most one paid row plus one unfinished checkout.
 * Unfinished checkouts are replaced by the next one; paid rows are replaced only by a higher tier.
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
  case 'pending_checkout':return `You have an unfinished checkout for ${planName}. Resume it, or choose another plan to replace it.`;
  case 'active':return `You already subscribe to ${planName}. To switch plans, use Change plan in Billing.`;
  case 'ending':return `Your ${planName} renewal is cancelled and access continues${until}. You can restart this plan after it ends, or upgrade to a higher one now.`;
  case 'granted':return `You have complimentary ${planName} access${until}.`;
  case 'payment_issue':return `Your ${planName} subscription has a payment problem or is paused. Resolve it from Billing.`;
 }
}

/** Nothing has been charged: starting another checkout may replace this row. */
export function isUncompletedCheckout(sub:OpenSubscription&{current_period_start?:string|null}){
 return sub.status==='created'||sub.status==='authenticated'||(sub.status==='pending'&&!sub.current_period_start);
}

const TIERS:Record<string,number>={personal_plus:1,personal_pro:2,ca_solo:1,ca_practice:2,ca_firm:3};
export const planTier=(code?:string|null)=>TIERS[(code||'').replace(/_annual$/,'')]??0;

/** Shown wherever an upgrade over a paid plan can be started. */
export const UPGRADE_TERMS='Upgrading charges the new plan now. Your current plan is cancelled only after that payment succeeds, and unused time is not refunded or credited.';

/** Why a paid row cannot be replaced by a new checkout for `target`, or null when it is an upgrade. */
export function upgradeBlockedMessage(
 held:OpenSubscription,heldPlan:{code?:string;name?:string}|null|undefined,target:{code:string;name:string},
){
 const heldTier=planTier(heldPlan?.code),targetTier=planTier(target.code);
 if(heldTier&&targetTier>heldTier)return null;
 const state=checkoutState(held),name=heldPlan?.name||'another plan';
 if(state!=='active'||heldPlan?.code===target.code)return blockedCheckoutMessage(state,name,held.current_period_end);
 return targetTier===heldTier
  ?`To switch ${name} between monthly and yearly billing, use Change plan in Billing.`
  :`${target.name} is below your ${name} plan. To downgrade, use Change plan in Billing.`;
}
