import assert from 'node:assert/strict';
import {verifyProviderLifecycle} from '../scripts/dev/verify-razorpay-lifecycle.mjs';

const env={RAZORPAY_KEY_ID:'rzp_test_synthetic',RAZORPAY_KEY_SECRET:'synthetic-secret'};
const originalPayment={entity:'payment',id:'pay_synthetic',amount:19900,currency:'INR',captured:true,
 status:'refunded',refund_status:'full',amount_refunded:19900,email:'must-not-appear@example.invalid'};
const originalRefund={entity:'refund',id:'rfnd_synthetic',payment_id:'pay_synthetic',amount:19900,currency:'INR',status:'processed'};
let payment,refunds,calls;
const reset=()=>{payment={...originalPayment};refunds=[{...originalRefund}];calls=[];};
const fetchImpl=async(url,options)=>{
 calls.push(url);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
 assert.match(url,/^https:\/\/api\.razorpay\.com\/v1\/payments\/pay_synthetic(?:$|\/refunds\?count=100&skip=\d+$)/);
 return {ok:true,json:async()=>url.endsWith('/pay_synthetic')?payment:{entity:'collection',items:refunds}};
};
const verify=(overrides={})=>verifyProviderLifecycle({mode:'test',paymentId:'pay_synthetic',amountPaise:19900,env,fetchImpl,...overrides});
reset();
const passed=await verify();
assert.equal(passed.providerLifecycleVerified,true);
assert.equal(passed.applicationReconciliation,'not_checked');
assert(!JSON.stringify(passed).includes('must-not-appear'));
assert.equal(calls.length,2);
reset();refunds=[{...originalRefund,id:'rfnd_first',amount:10000},{...originalRefund,id:'rfnd_second',amount:9900}];
assert.equal((await verify()).providerLifecycleVerified,true,'distinct processed partial refunds can complete a full refund');
reset();
let refundPage=0;
const pagedFetch=async(url,options)=>{
 assert.equal(options.method,'GET');
 return {ok:true,json:async()=>url.endsWith('/pay_synthetic')?payment:{entity:'collection',items:refundPage++===0
  ?Array.from({length:100},(_,i)=>({...originalRefund,id:`rfnd_${i}`,amount:199})):[]}};
};
assert.equal((await verify({fetchImpl:pagedFetch})).providerLifecycleVerified,true);
assert.equal(refundPage,2,'a full first page requires a terminal page');
for(const overrides of [{mode:'live'},{mode:''},{paymentId:'pay_bad/path'},{amountPaise:199.5},{amountPaise:99},
 {env:{...env,RAZORPAY_KEY_SECRET:''}}]){
 reset();await assert.rejects(()=>verify(overrides));assert.equal(calls.length,0);
}
for(const overrides of [{id:'pay_other'},{amount:100},{currency:'USD'}]){
 reset();Object.assign(payment,overrides);await assert.rejects(()=>verify(),/does not match/);
}
for(const overrides of [{captured:false},{status:'authorized'},{status:'captured'},{amount_refunded:0},{refund_status:'partial'}]){
 reset();Object.assign(payment,overrides);assert.equal((await verify()).providerLifecycleVerified,false);
}
for(const status of ['pending','failed']){
 reset();refunds[0].status=status;assert.equal((await verify()).providerLifecycleVerified,false);
}
reset();refunds=[];assert.equal((await verify()).providerLifecycleVerified,false);
reset();refunds[0].amount=100;assert.equal((await verify()).providerLifecycleVerified,false);
for(const overrides of [{payment_id:'pay_other'},{currency:'USD'},{amount:19901},{amount:0},{status:'unknown'},{id:'bad'}]){
 reset();Object.assign(refunds[0],overrides);await assert.rejects(()=>verify());
}
reset();refunds.push({...refunds[0]});await assert.rejects(()=>verify(),/duplicate/);
reset();refunds=Array.from({length:100},(_,i)=>({...originalRefund,id:`rfnd_${i}`,amount:1}));
await assert.rejects(()=>verify(),/verification limit/);assert.equal(calls.length,11);
reset();await assert.rejects(()=>verify({fetchImpl:async()=>({ok:false,status:401})}),/HTTP 401/);
reset();await assert.rejects(()=>verify({fetchImpl:async()=>({ok:true,json:async()=>{throw Error('invalid JSON')}})}));
console.log('PASS read-only provider evidence: mode isolation, captured/full-refund requirements, pending/failed/partial refunds, mismatches, duplicate/pagination limits and redaction');
