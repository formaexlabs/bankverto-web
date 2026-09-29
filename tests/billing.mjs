import assert from 'node:assert/strict';
import {createRazorpayPlan,findRazorpayPlanByCode,razorpaySubscriptionTotalCount} from '../lib/razorpay.ts';

process.env.RAZORPAY_KEY_ID='rzp_test_bankverto';
process.env.RAZORPAY_KEY_SECRET='secret';
process.env.RAZORPAY_MONTHLY_TOTAL_COUNT='12';
process.env.RAZORPAY_YEARLY_TOTAL_COUNT='3';

const originalFetch=globalThis.fetch;
try{
 let calls=[];
 globalThis.fetch=async(url,init={})=>{
  calls.push({url:String(url),init});
  return new Response(JSON.stringify({
   id:'plan_created',
   period:'monthly',
   interval:1,
   item:{amount:14900,currency:'INR'},
   notes:{bankverto_plan_code:'personal_plus'},
  }),{status:200,headers:{'Content-Type':'application/json'}});
 };
 const created=await createRazorpayPlan({code:'personal_plus',name:'Bankverto Plus monthly',amountPaise:14900,period:'monthly',description:'Plus'});
 assert.equal(created.id,'plan_created');
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://api.razorpay.com/v1/plans');
 assert.equal(calls[0].init.method,'POST');
 const body=JSON.parse(String(calls[0].init.body));
 assert.deepEqual(body.notes,{bankverto_plan_code:'personal_plus'});
 assert.equal(body.item.amount,14900);
 assert.equal(body.item.currency,'INR');

 calls=[];
 globalThis.fetch=async(url)=>{
  calls.push(String(url));
  return new Response(JSON.stringify({items:[
   {id:'plan_other',period:'monthly',interval:1,item:{amount:99900,currency:'INR'},notes:{bankverto_plan_code:'unrelated'}},
   {id:'plan_plus',period:'monthly',interval:1,item:{amount:14900,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
  ]}),{status:200,headers:{'Content-Type':'application/json'}});
 };
 const recovered=await findRazorpayPlanByCode({code:'personal_plus',amountPaise:14900,period:'monthly'});
 assert.equal(recovered.id,'plan_plus');
 assert.equal(calls[0],'https://api.razorpay.com/v1/plans?count=100&skip=0');

 globalThis.fetch=async()=>new Response(JSON.stringify({items:[
  {id:'plan_bad',period:'monthly',interval:1,item:{amount:15000,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
 ]}),{status:200,headers:{'Content-Type':'application/json'}});
 await assert.rejects(()=>findRazorpayPlanByCode({code:'personal_plus',amountPaise:14900,period:'monthly'}),/razorpay_plan_conflict/);

 globalThis.fetch=async()=>new Response(JSON.stringify({items:[
  {id:'plan_a',period:'monthly',interval:1,item:{amount:14900,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
  {id:'plan_b',period:'monthly',interval:1,item:{amount:14900,currency:'INR'},notes:{bankverto_plan_code:'personal_plus'}},
 ]}),{status:200,headers:{'Content-Type':'application/json'}});
 await assert.rejects(()=>findRazorpayPlanByCode({code:'personal_plus',amountPaise:14900,period:'monthly'}),/razorpay_plan_conflict/);

 assert.equal(razorpaySubscriptionTotalCount('monthly'),12);
 assert.equal(razorpaySubscriptionTotalCount('yearly'),3);
 console.log('PASS deferred Razorpay catalog sync is tagged, recoverable and term-checked');
}finally{
 globalThis.fetch=originalFetch;
}
