import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
 razorpayKeyMode,verifyRazorpayWebhook,verifyRazorpayOrderSignature,
 verifyRazorpaySubscriptionSignature
} from '../lib/razorpay.ts';

// Completely offline: no fetch, Razorpay account, Supabase mutations or charge.
const original={};
for(const name of ['RAZORPAY_KEY_ID','NEXT_PUBLIC_RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET']){
 original[name]=process.env[name];delete process.env[name];
}
try{
 assert.equal(razorpayKeyMode(),'missing');
 process.env.RAZORPAY_KEY_ID='rzp_test_synthetic';
 assert.equal(razorpayKeyMode(),'test');
 process.env.RAZORPAY_KEY_ID='rzp_live_synthetic';
 assert.equal(razorpayKeyMode(),'live');
 process.env.RAZORPAY_KEY_ID='rzp_unrecognized_synthetic';
 assert.equal(razorpayKeyMode(),'invalid');
 process.env.RAZORPAY_KEY_ID='rzp_test_synthetic';
 process.env.RAZORPAY_KEY_SECRET='unit-test-server-key';
 process.env.RAZORPAY_WEBHOOK_SECRET='unit-test-webhook-signature-key';
 const sign=(value,key)=>crypto.createHmac('sha256',key).update(value).digest('hex');
 const payload=JSON.stringify({
  event:'subscription.charged',created_at:1760000000,
  payload:{subscription:{entity:{id:'sub_synthetic'}}}
 });
 const validWebhook=sign(payload,process.env.RAZORPAY_WEBHOOK_SECRET);
 assert(verifyRazorpayWebhook(payload,validWebhook));
 assert(!verifyRazorpayWebhook(payload.replace('charged','cancelled'),validWebhook),
  'Webhook signature must cover the exact raw request bytes');
 assert(!verifyRazorpayWebhook(payload,'00'.repeat(32)));
 assert(!verifyRazorpayWebhook(payload,'not-a-hex-digest'));
 const order='order_synthetic';
 const payment='pay_synthetic';
 const goodOrder=sign(order+'|'+payment,process.env.RAZORPAY_KEY_SECRET);
 assert(verifyRazorpayOrderSignature(order,payment,goodOrder));
 assert(!verifyRazorpayOrderSignature(order,'pay_attacker',goodOrder));
 const subscription='sub_synthetic';
 const goodSubscription=sign(payment+'|'+subscription,process.env.RAZORPAY_KEY_SECRET);
 assert(verifyRazorpaySubscriptionSignature(subscription,payment,goodSubscription));
 assert(!verifyRazorpaySubscriptionSignature('sub_attacker',payment,goodSubscription));
 const sync=fs.readFileSync('app/api/billing/sync-plans/route.ts','utf8');
 const status=fs.readFileSync('app/api/billing/admin-status/route.ts','utf8');
 const form=fs.readFileSync('app/(app)/admin/RazorpayActivation.tsx','utf8');
 assert(sync.includes("providerReadiness.mode!=='live'"));
 assert(status.includes("provider.mode==='live'"));
 assert(form.includes("status.mode==='test'"));
 const sql=fs.readFileSync('supabase/migrations/20261006174500_reconcile_razorpay_refunds.sql','utf8');
 assert(sql.includes('on conflict(razorpay_event_id) do nothing'),
  'Provider webhook event ID needs DB idempotency');
 assert(sql.includes('payment_amount_mismatch'),
  'PAYG capture must reject wrong amount/currency');
 assert(sql.includes('refund.processed')&&sql.includes('payg_refund_reversal'),
  'Refund events must reverse PAYG credits without duplication');
 console.log('PASS Razorpay offline signature tamper, test-vs-live isolation, webhook idempotency and refund invariants');
}finally{
 for(const [key,value] of Object.entries(original)){
  if(value===undefined)delete process.env[key];
  else process.env[key]=value;
 }
}
