// Execute the shipped PL/pgSQL handler in an ephemeral PostgreSQL engine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;`);
 const schema=JSON.parse(fs.readFileSync(new URL('./fixtures/schema.json',import.meta.url),'utf8'));
 for(const name of ['billing_plans','subscriptions','payment_transactions','billing_webhook_events','payg_packs','payg_credit_ledger']){
  const columns=schema.filter(c=>c.table_name===name).map(c=>`"${c.column_name}" ${c.data_type}${c.column_default?' default '+c.column_default:''}`);
  await db.exec(`create table public.${name}(${columns.join(',')});`);
 }
 await db.exec(`
 create unique index webhook_event_unique on billing_webhook_events(razorpay_event_id);
 create unique index payment_id_unique on payment_transactions(razorpay_payment_id);
 create unique index order_id_unique on payment_transactions(razorpay_order_id);
 create unique index payg_ledger_payment_unique on payg_credit_ledger(payment_transaction_id) where payment_transaction_id is not null;
 `);
 for(const name of ['20260927168000_atomic_billing_webhooks.sql','20261006174500_reconcile_razorpay_refunds.sql'])await db.exec(fs.readFileSync('supabase/migrations/'+name,'utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261017053619_billing_webhook_refund_ordering.sql','utf8'));
 await db.exec(fs.readFileSync('supabase/migrations/20261018125426_prevent_subscription_auth_regression.sql','utf8'));
 const user='11111111-1111-4111-8111-111111111111',workspace='22222222-2222-4222-8222-222222222222';
 await db.query("insert into payg_packs(code,pages,active) values('fixture_pack',100,true)");
 const purchase=async suffix=>{
  const row=(await db.query(`insert into payment_transactions(user_id,workspace_id,kind,status,amount_inr_paise,currency,razorpay_order_id,metadata)
   values($1,$2,'payg','created',10000,'INR',$3,'{"pages":100,"pack_code":"fixture_pack"}') returning id`,[user,workspace,'order_'+suffix])).rows[0];
  return {id:row.id,payment:{id:'pay_'+suffix,order_id:'order_'+suffix,amount:10000,currency:'INR',status:'captured'}};
 };
 const hook=async(id,event,payload,time=100)=> (await db.query('select apply_billing_webhook($1,$2,$3,$4) result',[id,event,time,payload])).rows[0].result;
 const tx=async p=>(await db.query('select * from payment_transactions where id=$1',[p.id])).rows[0];
 const credits=async p=>Number((await db.query('select coalesce(sum(pages_delta),0) pages from payg_credit_ledger where payment_transaction_id=$1',[p.id])).rows[0].pages);
 const refund=(p,id,amount,total)=>({refund:{entity:{id,payment_id:p.payment.id,amount,currency:'INR'}},payment:{entity:{...p.payment,...(total===undefined?{}:{amount_refunded:total})}}});
 const p=await purchase('lifecycle');
 await hook('authorized','payment.authorized',{payment:{entity:p.payment}});
 assert.equal(await credits(p),0,'authorization grants no credits');
 await assert.rejects(hook('bad_amount','payment.captured',{payment:{entity:{...p.payment,amount:9999}}}),/payment_amount_mismatch/);
 assert.equal((await db.query("select count(*)::int n from billing_webhook_events where razorpay_event_id='bad_amount'")).rows[0].n,0,'rejected event rolls back its receipt');
 await hook('capture','payment.captured',{payment:{entity:p.payment}});
 assert.equal(await credits(p),100);
 assert.equal((await hook('capture','payment.captured',{payment:{entity:p.payment}})).duplicate,true);
 await hook('order','order.paid',{order:{entity:{id:p.payment.order_id,amount_paid:10000,currency:'INR'}}});
 assert.equal(await credits(p),100,'capture and order events grant once');
 await hook('failed_attempt_late','payment.failed',{payment:{entity:{...p.payment,id:'pay_failed_attempt',status:'failed'}}},99);
 assert.equal((await tx(p)).razorpay_payment_id,p.payment.id,'failed attempt cannot replace the captured payment ID');
 assert.equal((await tx(p)).status,'captured');
 await hook('partial','refund.processed',refund(p,'rfnd_partial',4000,4000));
 assert.equal((await tx(p)).status,'partially_refunded');
 assert.equal(await credits(p),100,'partial refund retains credits for operator review');
 await hook('partial_replay','refund.processed',refund(p,'rfnd_partial',4000,4000));
 assert.equal((await tx(p)).metadata.refunded_amount_paise,4000,'refund ID is idempotent across event IDs');
 await hook('partial_capture_late','payment.captured',{payment:{entity:p.payment}},95);
 assert.equal((await tx(p)).status,'partially_refunded');
 await hook('remaining','refund.processed',refund(p,'rfnd_remaining',6000,10000));
 assert.equal((await tx(p)).status,'refunded');
 assert.equal(await credits(p),0,'full refund reverses credits exactly once');
 await hook('capture_late','payment.captured',{payment:{entity:p.payment}},90);
 assert.equal((await tx(p)).status,'refunded','late capture cannot erase a full refund');
 await hook('failed_late','payment.failed',{payment:{entity:p.payment}},91);
 assert.equal((await tx(p)).status,'refunded','late failure cannot erase a full refund');
 assert.equal(await credits(p),0);
 console.log('PASS capture, authorization, amount validation, replay, partial/full refund and delayed payment state');

 const out=await purchase('out_of_order');
 await hook('out_capture','payment.captured',{payment:{entity:out.payment}});
 await hook('out_b','refund.processed',refund(out,'rfnd_b',6000,10000),110);
 await hook('out_a','refund.processed',refund(out,'rfnd_a',4000,4000),105);
 assert.equal((await tx(out)).metadata.refunded_amount_paise,10000,'older refund does not add to a cumulative provider total');
 assert.equal(await credits(out),0);
 await hook('out_b_duplicate','refund.processed',refund(out,'rfnd_b',6000,10000),111);
 assert.equal(await credits(out),0);
 console.log('PASS out-of-order partial refunds and distinct-event replay retain exact totals and one reversal');

 const noSnapshot=await purchase('without_snapshot');
 await hook('no_snapshot_capture','payment.captured',{payment:{entity:noSnapshot.payment}});
 await hook('no_snapshot_a','refund.processed',refund(noSnapshot,'rfnd_no_snapshot_a',3000));
 // Simulate an existing record created before the new observed-amount field.
 await db.query("update payment_transactions set metadata=metadata-'refund_event_amount_paise' where id=$1",[noSnapshot.id]);
 await hook('no_snapshot_a_replay','refund.processed',refund(noSnapshot,'rfnd_no_snapshot_a',3000));
 await hook('no_snapshot_b','refund.processed',refund(noSnapshot,'rfnd_no_snapshot_b',7000));
 assert.equal((await tx(noSnapshot)).metadata.refunded_amount_paise,10000);
 assert.equal((await tx(noSnapshot)).metadata.refund_event_amount_paise,10000);
 assert.equal(await credits(noSnapshot),0,'legacy receipt recovery sums distinct refund IDs');
 const beforeInvalid=await tx(noSnapshot);
 await assert.rejects(hook('over_refund','refund.processed',refund(noSnapshot,'rfnd_excess',1)),/refund_amount_mismatch/);
 await assert.rejects(hook('foreign_currency','refund.processed',{refund:{entity:{id:'rfnd_usd',payment_id:noSnapshot.payment.id,amount:1,currency:'USD'}}}),/refund_currency_mismatch/);
 assert.deepEqual(await tx(noSnapshot),beforeInvalid,'invalid refunds make no partial mutation');
 console.log('PASS refunds without cumulative snapshots, legacy receipt recovery and atomic invalid-refund rejection');

 for(const full of [false,true]){
  const early=await purchase(full?'early_full':'early_partial');
  await hook('early_auth_'+full,'payment.authorized',{payment:{entity:early.payment}});
  await hook('early_refund_'+full,'refund.processed',refund(early,'rfnd_early_'+full,full?10000:4000));
  assert.equal(await credits(early),0,'refund before capture cannot subtract ungranted credits');
  await hook('early_capture_'+full,'payment.captured',{payment:{entity:early.payment}});
  assert.equal((await tx(early)).status,full?'refunded':'partially_refunded');
  assert.equal(await credits(early),full?0:100);
  if(!full){
   await hook('early_remaining','refund.processed',refund(early,'rfnd_early_remaining',6000));
   assert.equal(await credits(early),0);
  }
 }
 console.log('PASS refunds arriving before capture preserve status and never create unearned credit debt');


 for(const [currency,amount] of [['USD',1234],['JPY',1234],['KWD',1230]]){
  const suffix='global_'+currency;
  const row=(await db.query(`insert into payment_transactions(user_id,workspace_id,kind,status,amount_inr_paise,currency,razorpay_order_id,metadata)
   values($1,$2,'payg','created',$3,$4,$5,'{"pages":100,"pack_code":"fixture_pack"}') returning id`,[user,workspace,amount,currency,'order_'+suffix])).rows[0];
  const payment={id:'pay_'+suffix,order_id:'order_'+suffix,amount,currency,status:'captured'};
  const record={id:row.id,payment};
  await hook(suffix+'_capture','payment.captured',{payment:{entity:payment}});
  assert.equal(await credits(record),100);
  assert.equal((await tx(record)).currency,currency);
  assert.equal(Number((await tx(record)).amount_inr_paise),amount,'provider minor units are not divided by 100 or relabelled');
  await assert.rejects(hook(suffix+'_wrong_ccy','refund.processed',{refund:{entity:{id:'rfnd_wrong_'+suffix,payment_id:payment.id,amount,currency:'INR'}}}),/refund_currency_mismatch/);
  const payload={refund:{entity:{id:'rfnd_'+suffix,payment_id:payment.id,amount,currency}},payment:{entity:{...payment,amount_refunded:amount}}};
  await hook(suffix+'_refund','refund.processed',payload);
  await hook(suffix+'_refund_replay','refund.processed',payload);
  await hook(suffix+'_late_capture','payment.captured',{payment:{entity:payment}},90);
  assert.equal((await tx(record)).status,'refunded');
  assert.equal(await credits(record),0,'foreign refund reverses credits once across replay and delayed capture');
 }
 console.log('PASS USD, JPY and KWD exact minor-unit capture, cross-currency refund rejection, refund replay and credit reversal');

 const plan=(await db.query("insert into billing_plans(code,family,active,razorpay_plan_id,billing_interval) values('fixture_personal','personal',true,'plan_fixture','monthly') returning id")).rows[0];
 await db.query("insert into billing_plans(code,family,active,razorpay_plan_id,billing_interval) values('fixture_ca','ca',true,'plan_other_family','monthly')");
 const subId=(await db.query("insert into subscriptions(user_id,workspace_id,plan_id,status,razorpay_subscription_id,billing_interval) values($1,$2,$3,'created','sub_fixture','monthly') returning id",[user,workspace,plan.id])).rows[0].id;
 const sub={id:'sub_fixture',plan_id:'plan_fixture',current_start:1700000000,current_end:4102444800};
 const subStatus=async()=>(await db.query('select * from subscriptions where id=$1',[subId])).rows[0];
 for(const [event,status,time] of [['authenticated','authenticated',200],['activated','active',201],['pending','pending',202],['halted','halted',203],['resumed','active',204],['paused','paused',205],['resumed','active',206]]){
  await hook('sub_'+event+'_'+time,'subscription.'+event,{subscription:{entity:sub}},time);
  assert.equal((await subStatus()).status,status);
  if(status!=='authenticated'){
   const beforeAuth=await subStatus();
   for(const authTime of [time-1,time,time+100]){
    await hook('sub_delayed_auth_'+time+'_'+authTime,'subscription.authenticated',{
     subscription:{entity:{...sub,status:'active',current_start:null,current_end:null}},
    },authTime);
    assert.deepEqual(await subStatus(),beforeAuth,'late authentication cannot regress status, paid period, cancellation or event watermark');
   }
  }
 }
 const renewalPayment={id:'pay_renewal',order_id:'order_renewal',amount:10000,currency:'INR',status:'captured'};
 const charged={subscription:{entity:sub},payment:{entity:renewalPayment}};
 await hook('sub_renewal','subscription.charged',charged,207);
 const renewal={id:(await db.query("select id from payment_transactions where razorpay_payment_id='pay_renewal'")).rows[0].id,payment:renewalPayment};
 assert.equal((await tx(renewal)).user_id,user);
 assert.equal((await tx(renewal)).workspace_id,workspace);
 await hook('sub_refund','refund.processed',refund(renewal,'rfnd_renewal',10000),208);
 await hook('sub_renewal_delayed','subscription.charged',charged,207);
 assert.equal((await tx(renewal)).status,'refunded','subscription charge replay preserves refund status');
 assert.equal((await db.query("select count(*)::int n from payment_transactions where razorpay_payment_id='pay_renewal'")).rows[0].n,1);
 await assert.rejects(hook('sub_bad_family','subscription.activated',{subscription:{entity:{...sub,plan_id:'plan_other_family'}}},209),/provider_plan_mismatch/);
 assert.equal((await subStatus()).plan_id,plan.id);
 await hook('sub_cancel_at_end','subscription.cancelled',{subscription:{entity:{...sub,cancel_at_cycle_end:1}}},210);
 assert.equal((await subStatus()).status,'active');
 assert.equal((await subStatus()).cancel_at_period_end,true);
 const renewalCancelled=await subStatus();
 await hook('sub_auth_after_cancel_request','subscription.authenticated',{subscription:{entity:sub}},310);
 assert.deepEqual(await subStatus(),renewalCancelled,'late authentication cannot clear a cancellation request');
 await hook('sub_cancel_now','subscription.cancelled',{subscription:{entity:sub}},211);
 await hook('sub_old_activation','subscription.activated',{subscription:{entity:sub}},201);
 await hook('sub_same_time_activation','subscription.activated',{subscription:{entity:sub}},211);
 assert.equal((await subStatus()).status,'cancelled');
 const cancelled=await subStatus();
 await hook('sub_newer_auth_after_cancel','subscription.authenticated',{subscription:{entity:sub}},300);
 assert.deepEqual(await subStatus(),cancelled,'authentication cannot resurrect a cancelled subscription');
 for(const [terminal,time] of [['completed',400],['expired',401]]){
  await hook('sub_'+terminal,'subscription.'+terminal,{subscription:{entity:sub}},time);
  const ended=await subStatus();
  await hook('sub_auth_after_'+terminal,'subscription.authenticated',{subscription:{entity:sub}},500);
  assert.deepEqual(await subStatus(),ended,'authentication cannot resurrect a '+terminal+' subscription');
 }
 console.log('PASS subscription authorization, activation, renewal, pause/resume, scoped plans, cancellation and refunded renewal replay');
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  await assert.rejects(hook('forged_'+role,'payment.captured',{payment:{entity:p.payment}}),/permission denied/);
  await db.exec('reset role');
 }
 console.log('PASS billing mutation remains service-only');
}finally{await db.close();}
