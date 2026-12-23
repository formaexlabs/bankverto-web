import currencyData from './currency-data.json' with {type:'json'};
import crypto from "node:crypto";

const API_BASE = "https://api.razorpay.com/v1";

export const RAZORPAY_REQUIRED_WEBHOOK_EVENTS = [
  "payment.authorized",
  "payment.captured",
  "payment.failed",
  "order.paid",
  "refund.processed",
  "subscription.authenticated",
  "subscription.activated",
  "subscription.charged",
  "subscription.pending",
  "subscription.halted",
  "subscription.paused",
  "subscription.resumed",
  "subscription.cancelled",
  "subscription.completed",
  "subscription.expired",
] as const;

export function razorpayWebhookRequirements(){
  const appUrl=(process.env.NEXT_PUBLIC_APP_URL||"https://bankverto.com").replace(/\/+$/,"");
  return {
    endpoint:`${appUrl}/api/billing/webhook`,
    events:[...RAZORPAY_REQUIRED_WEBHOOK_EVENTS],
  };
}

function configuredKeyId() {
  // Compatibility for the existing deployment: Razorpay key IDs are public
  // identifiers. Secrets remain server-only and are never read from NEXT_PUBLIC_*.
  return process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
}

function credentials() {
  const keyId = configuredKeyId();
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay server configuration is missing");
  return { keyId, keySecret };
}

async function razorpayFetch(path: string, init: RequestInit = {}) {
  const { keyId, keySecret } = credentials();
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
    signal:AbortSignal.timeout(20000),
  });
  const text = await response.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = { error: { description: text } }; }
  if (!response.ok) throw new Error(String(data?.error?.description || "Razorpay request failed"));
  return data;
}

export async function fetchRazorpayPayment(paymentId:string) {
  return razorpayFetch(`/payments/${encodeURIComponent(paymentId)}`);
}

export async function fetchRazorpaySubscription(subscriptionId:string) {
  return razorpayFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`);
}

export async function fetchRazorpayOrderPayments(orderId:string) {
  return razorpayFetch(`/orders/${encodeURIComponent(orderId)}/payments`);
}

export function razorpayKeyId() {
  return credentials().keyId;
}

export async function verifyRazorpayPlanPrice(input:{planId:string;currency:string;amountMinor:number;period:string}) {
 const plan=await razorpayFetch(`/plans/${encodeURIComponent(input.planId)}`);
 if(plan?.id!==input.planId||plan.period!==input.period||Number(plan.interval)!==1
   ||plan.item?.currency!==input.currency||Number(plan.item?.amount??plan.item?.unit_amount)!==input.amountMinor){
  throw new Error('Provider plan price does not match the configured checkout price');
 }
}

export async function createRazorpayPlan(input:{code:string;name:string;amountPaise:number;period:"monthly"|"yearly";description:string}) {
  return razorpayFetch("/plans", {
    method:"POST",
    body:JSON.stringify({
      period:input.period,
      interval:1,
      item:{name:input.name,amount:input.amountPaise,currency:"INR",description:input.description},
      notes:{bankverto_plan_code:input.code},
    }),
  });
}

export async function findRazorpayPlanByCode(input:{code:string;amountPaise:number;period:"monthly"|"yearly"}) {
  const matches:any[]=[];
  for(let skip=0;skip<1000;skip+=100){
    const data=await razorpayFetch(`/plans?count=100&skip=${skip}`);
    const items=Array.isArray(data?.items)?data.items:[];
    matches.push(...items.filter((item:any)=>item?.notes?.bankverto_plan_code===input.code));
    if(items.length<100)break;
  }
  if(matches.length>1)throw new Error("razorpay_plan_conflict");
  const match=matches[0];
  if(!match)return null;
  const amount=Number(match?.item?.amount??match?.item?.unit_amount);
  const currency=String(match?.item?.currency||"").toUpperCase();
  if(match.period!==input.period||Number(match.interval)!==1||amount!==input.amountPaise||currency!=="INR"){
    throw new Error("razorpay_plan_conflict");
  }
  return match;
}

export function razorpaySubscriptionTotalCount(interval:string) {
  const yearly=interval==="yearly";
  const key=yearly?"RAZORPAY_YEARLY_TOTAL_COUNT":"RAZORPAY_MONTHLY_TOTAL_COUNT";
  const raw=process.env[key]?.trim();
  if(!raw)return yearly?10:120;
  // parseInt("12months"), parseInt("1.5") and parseInt("1e2") all
  // silently accept malformed settings. Billing periods must never be
  // truncated into a different subscription contract.
  const value=/^\d+$/.test(raw)?Number(raw):NaN;
  const max=yearly?10:120;
  if(!Number.isSafeInteger(value)||value<1||value>max)throw new Error(`${key} must be an integer between 1 and ${max}`);
  return value;
}

export async function createRazorpaySubscription(input:{planId:string;notes:Record<string,string>;totalCount:number}) {
  return razorpayFetch("/subscriptions", {
    method:"POST",
    body:JSON.stringify({
      plan_id:input.planId,
      total_count:input.totalCount,
      quantity:1,
      customer_notify:true,
      notes:input.notes,
    }),
  });
}

export async function findRazorpaySubscriptionByCheckout(input:{planId:string;checkoutKey:string;userId:string;workspaceId:string|null}) {
  const from=Math.floor(Date.now()/1000)-7*24*60*60;
  for(let skip=0;skip<500;skip+=100){
    const data=await razorpayFetch(`/subscriptions?plan_id=${encodeURIComponent(input.planId)}&from=${from}&count=100&skip=${skip}`);
    const items=Array.isArray(data?.items)?data.items:[];
    const match=items.find((item:any)=>{
      const notes=item?.notes||{};
      return notes.bankverto_checkout_key===input.checkoutKey
        && notes.bankverto_user_id===input.userId
        && String(notes.bankverto_workspace_id||"")===String(input.workspaceId||"");
    });
    if(match)return match;
    if(items.length<100)break;
  }
  return null;
}

export async function razorpayUpdateSubscription(subscriptionId:string,input:{planId:string;quantity?:number;remainingCount?:number;scheduleChangeAt?:"now"|"cycle_end";customerNotify?:boolean}){
 return razorpayFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`,{method:"PATCH",body:JSON.stringify({plan_id:input.planId,quantity:input.quantity??1,remaining_count:input.remainingCount,schedule_change_at:input.scheduleChangeAt??"now",customer_notify:input.customerNotify??true})});
}

export async function razorpayCancelSubscription(subscriptionId:string,{atCycleEnd=true}={}) {
  return razorpayFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
    method:"POST",
    body:JSON.stringify({cancel_at_cycle_end:atCycleEnd?1:0}),
  });
}

export async function createRazorpayOrder(input:{amountPaise:number;currency?:string;receipt:string;notes:Record<string,string>}) {
  const currency=input.currency||'INR';
  const exponent=(currencyData.providerExponents as Record<string,number>)[currency];
  if(exponent===undefined)throw new Error('Unsupported billing currency');
  if(!Number.isSafeInteger(input.amountPaise)||input.amountPaise<(currency==='INR'?100:1)||(exponent===3&&input.amountPaise%10!==0)){
    throw new Error("Order amount must be an integer of at least 100 paise");
  }
  if(!input.receipt||input.receipt.length>40)throw new Error("Order receipt must contain 1 to 40 characters");
  return razorpayFetch("/orders", {
    method:"POST",
    body:JSON.stringify({
      amount:input.amountPaise,
      currency,
      receipt:input.receipt,
      notes:input.notes,
    }),
  });
}

function timingSafeHex(expectedHex:string,receivedHex:string) {
  if(!/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const a=Buffer.from(expectedHex,"hex"),b=Buffer.from(receivedHex,"hex");
  return a.length===b.length&&crypto.timingSafeEqual(a,b);
}

export function verifyRazorpayWebhook(rawBody:string|Uint8Array,signature:string) {
  const secret=process.env.RAZORPAY_WEBHOOK_SECRET;
  if(!secret) throw new Error("Razorpay webhook secret is missing");
  const digest=crypto.createHmac("sha256",secret).update(rawBody).digest("hex");
  return timingSafeHex(digest,signature);
}

export function verifyRazorpayOrderSignature(orderId:string,paymentId:string,signature:string) {
  const {keySecret}=credentials();
  const digest=crypto.createHmac("sha256",keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return timingSafeHex(digest,signature);
}

export function verifyRazorpaySubscriptionSignature(subscriptionId:string,paymentId:string,signature:string) {
  const {keySecret}=credentials();
  const digest=crypto.createHmac("sha256",keySecret).update(`${paymentId}|${subscriptionId}`).digest("hex");
  return timingSafeHex(digest,signature);
}


export function razorpayKeyMode(): "live"|"test"|"invalid"|"missing" {
  const value=configuredKeyId();
  if(!value)return "missing";
  if(/^rzp_live_[A-Za-z0-9]+$/.test(value))return "live";
  if(/^rzp_test_[A-Za-z0-9]+$/.test(value))return "test";
  return "invalid";
}

export async function razorpayReadinessStatus() {
  const mode=razorpayKeyMode();
  const apiConfigured=Boolean(configuredKeyId()&&process.env.RAZORPAY_KEY_SECRET);
  const webhookConfigured=Boolean(process.env.RAZORPAY_WEBHOOK_SECRET);
  let providerReachable=false;
  if(apiConfigured){
    try{
      await razorpayFetch("/plans?count=1&skip=0");
      providerReachable=true;
    }catch{}
  }
  return {apiConfigured,webhookConfigured,providerReachable,mode};
}

