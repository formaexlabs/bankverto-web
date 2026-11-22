import assert from 'node:assert/strict';
import {
 loadRazorpayCheckout,openRazorpayCheckout,CheckoutDismissed,
} from '../lib/razorpay-checkout.ts';

const original={window:globalThis.window,document:globalThis.document,
 setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
const scripts=[];
const timers=new Map();
let timerId=0;
let current;
class Checkout{
 constructor(options){this.options=options;this.events={};this.closed=false;current=this}
 on(event,handler){this.events[event]=handler}
 open(){this.opened=true}
 close(){this.closed=true;this.options.modal.ondismiss()}
}

try{
 globalThis.window={};
 globalThis.document={
  createElement:()=>({remove(){this.removed=true}}),
  head:{appendChild:script=>scripts.push(script)},
 };
 globalThis.setTimeout=callback=>{const id=++timerId;timers.set(id,callback);return id};
 globalThis.clearTimeout=id=>timers.delete(id);

 const first=loadRazorpayCheckout();
 assert.equal(loadRazorpayCheckout(),first,'concurrent callers share one script');
 assert.equal(scripts.length,1);
 assert.equal(scripts[0].src,'https://checkout.razorpay.com/v1/checkout.js');
 window.Razorpay=Checkout;
 scripts[0].onload();
 await first;
 assert.equal(timers.size,0);
 await loadRazorpayCheckout();
 assert.equal(scripts.length,1,'reuse a loaded provider');

 delete window.Razorpay;
 const failed=loadRazorpayCheckout();
 scripts.at(-1).onerror();
 await assert.rejects(failed,/could not load/);
 assert.equal(scripts.at(-1).removed,true);

 const timedOut=loadRazorpayCheckout();
 assert.equal(scripts.length,3,'retry adds a fresh script');
 [...timers.values()][0]();
 await assert.rejects(timedOut,/too long/);
 assert.equal(scripts.at(-1).removed,true);
 assert.equal(timers.size,0);

 const unavailable=loadRazorpayCheckout();
 scripts.at(-1).onload();
 await assert.rejects(unavailable,/unavailable/);
 assert.equal(scripts.at(-1).removed,true);

 const retry=loadRazorpayCheckout();
 window.Razorpay=Checkout;
 scripts.at(-1).onload();
 await retry;

 const result={razorpay_payment_id:'pay_synthetic',razorpay_signature:'synthetic_signature'};
 const paid=openRazorpayCheckout({key:'rzp_test_synthetic',order_id:'order_synthetic'});
 assert.equal(current.opened,true);
 assert.equal(current.options.image,"https://bankverto.com/icon-192.png");
 current.options.handler(result);
 current.options.modal.ondismiss();
 current.events['payment.failed']();
 assert.deepEqual(await paid,result,'late dismiss/failure cannot replace success');
 assert.equal(current.closed,false);

 const paymentFailed=openRazorpayCheckout({});
 const failureInstance=current;
 current.events['payment.failed']();
 assert.equal(failureInstance.closed,false,'a declined attempt must allow provider retry');
 current.options.modal.ondismiss();
 await assert.rejects(paymentFailed,/Payment failed/);

 const recovered=openRazorpayCheckout({});
 let recoveredSettled=false;
 recovered.then(()=>{recoveredSettled=true},()=>{recoveredSettled=true});
 current.events['payment.failed']();
 await Promise.resolve();
 assert.equal(recoveredSettled,false,'declined attempts keep the purchase locked while checkout is open');
 current.options.handler(result);
 current.options.modal.ondismiss();
 assert.deepEqual(await recovered,result,'success after a decline must verify and reach Billing');

 const dismissed=openRazorpayCheckout({});
 current.options.modal.ondismiss();
 await assert.rejects(dismissed,CheckoutDismissed);

 for(const invalid of [null,{},[],{...result,razorpay_signature:''}]){
  const malformed=openRazorpayCheckout({});
  current.options.handler(invalid);
  await assert.rejects(malformed,/confirmation is pending/);
 }

 window.Razorpay=class extends Checkout{open(){throw Error('modal startup failed')}};
 await assert.rejects(openRazorpayCheckout({}),/modal startup failed/);
 delete window.Razorpay;
 await assert.rejects(openRazorpayCheckout({}),/unavailable/);
 console.log('PASS checkout script deduplication, timeout/retry, failure, cancellation and success/dismiss races');
}finally{
 for(const [key,value] of Object.entries(original)){
  if(value===undefined)delete globalThis[key];else globalThis[key]=value;
 }
}
