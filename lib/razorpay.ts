import crypto from "node:crypto";

const API_BASE = "https://api.razorpay.com/v1";

function credentials() {
  const keyId = process.env.RAZORPAY_KEY_ID;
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

export function razorpayKeyId() {
  return credentials().keyId;
}

export async function createRazorpayPlan(input:{name:string;amountPaise:number;period:"monthly"|"yearly";description:string}) {
  return razorpayFetch("/plans", {
    method:"POST",
    body:JSON.stringify({
      period:input.period,
      interval:1,
      item:{name:input.name,amount:input.amountPaise,currency:"INR",description:input.description},
    }),
  });
}

export async function createRazorpaySubscription(input:{planId:string;notes:Record<string,string>}) {
  return razorpayFetch("/subscriptions", {
    method:"POST",
    body:JSON.stringify({
      plan_id:input.planId,
      quantity:1,
      customer_notify:true,
      notes:input.notes,
    }),
  });
}

export async function razorpayUpdateSubscription(subscriptionId:string,input:{planId:string;quantity?:number;remainingCount?:number;scheduleChangeAt?:"now"|"cycle_end";customerNotify?:boolean}){
 return razorpayFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`,{method:"PATCH",body:JSON.stringify({plan_id:input.planId,quantity:input.quantity??1,remaining_count:input.remainingCount,schedule_change_at:input.scheduleChangeAt??"now",customer_notify:input.customerNotify??true})});
}

export async function razorpayCancelSubscription(subscriptionId:string) {
  return razorpayFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
    method:"POST",
    body:JSON.stringify({cancel_at_cycle_end:1}),
  });
}

export async function createRazorpayOrder(input:{amountPaise:number;receipt:string;notes:Record<string,string>}) {
  return razorpayFetch("/orders", {
    method:"POST",
    body:JSON.stringify({
      amount:input.amountPaise,
      currency:"INR",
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

export function verifyRazorpayWebhook(rawBody:string,signature:string) {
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