// Execute the upgrade/supersede migration with the shipped webhook handler in PostgreSQL.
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
 alter table subscriptions add column if not exists provider_event_at bigint not null default 0;
 create unique index webhook_event_unique on billing_webhook_events(razorpay_event_id);
 create unique index payment_id_unique on payment_transactions(razorpay_payment_id);
 create unique index subscriptions_one_personal_open on subscriptions(user_id) where workspace_id is null and status in ('created','authenticated','active','pending','halted','paused');
 create unique index subscriptions_one_ca_open on subscriptions(workspace_id) where workspace_id is not null and status in ('created','authenticated','active','pending','halted','paused');
 `);
 const migration=name=>fs.readFileSync(new URL('../../database/supabase/migrations/'+name,import.meta.url),'utf8');
 await db.exec(migration('20261018125628_prevent_subscription_auth_regression.sql'));
 await db.exec(migration('20261223123414_tiered_checkout_supersede.sql'));
 await db.exec(migration('20261223123414_tiered_checkout_supersede.sql')); // safe to re-run

 const plan=async code=>(await db.query(`insert into billing_plans(id,code,family,billing_interval,razorpay_plan_id)
  values(gen_random_uuid(),$1,'personal','monthly',$2) returning id`,[code,'plan_'+code])).rows[0].id;
 const plus=await plan('personal_plus'),pro=await plan('personal_pro');
 const open=async(user,planId,ref,status='created')=>(await db.query(`insert into subscriptions(id,user_id,plan_id,status,razorpay_subscription_id,provider_event_at,metadata)
  values(gen_random_uuid(),$1,$2,$3,$4,0,'{}') returning id`,[user,planId,status,ref])).rows[0].id;
 let seq=0;
 const hook=(ref,planCode,event,time)=>db.query('select apply_billing_webhook($1,$2,$3,$4)',['evt_'+(++seq),event,time,
  {subscription:{entity:{id:ref,plan_id:'plan_'+planCode,current_start:1700000000,current_end:4102444800}}}]);
 const row=async id=>(await db.query('select status,metadata,current_period_end from subscriptions where id=$1',[id])).rows[0];

 const user='11111111-1111-4111-8111-111111111111';
 const lower=await open(user,plus,'sub_plus');
 await hook('sub_plus','personal_plus','subscription.activated',100);
 const higher=await open(user,pro,'sub_pro'); // checkout coexists with the paid plan
 await assert.rejects(open(user,pro,'sub_extra','authenticated'),/subscriptions_one_personal_checkout|duplicate key/);
 await hook('sub_pro','personal_pro','subscription.authenticated',200);
 assert.equal((await row(lower)).status,'active','authorization alone keeps the paid plan');
 await hook('sub_pro','personal_pro','subscription.pending',210);
 assert.equal((await row(lower)).status,'active','a failed charge keeps the paid plan');
 assert.equal((await row(higher)).status,'authenticated');
 await hook('sub_pro','personal_pro','subscription.activated',220);
 assert.equal((await row(higher)).status,'active');
 const replaced=await row(lower);
 assert.equal(replaced.status,'cancelled');
 assert.equal(replaced.metadata.superseded_by,higher);
 assert.equal(replaced.metadata.provider_cancel,'required');
 console.log('PASS higher plan replaces the lower one only after a successful charge');

 await db.query("update subscriptions set metadata=metadata-'provider_cancel' where id=$1",[lower]);
 await hook('sub_plus','personal_plus','subscription.charged',300);
 const late=await row(lower);
 assert.equal(late.status,'cancelled','a replaced subscription cannot come back');
 assert.equal(late.metadata.provider_cancel,'required','and is queued for cancellation again');
 assert.equal((await row(higher)).status,'active');
 console.log('PASS late charge on a replaced subscription is contained');

 const other='33333333-3333-4333-8333-333333333333';
 const abandoned=await open(other,plus,'sub_old');
 await db.query(`update subscriptions set status='cancelled',metadata='{"superseded_by":"new_checkout","provider_cancel":"required"}' where id=$1`,[abandoned]);
 await open(other,pro,'sub_new');
 await hook('sub_old','personal_plus','subscription.activated',400);
 const paid=await row(abandoned);
 assert.equal(paid.status,'active','a paid abandoned checkout still grants access when nothing else is paid');
 assert.equal(paid.metadata.provider_cancel,undefined);
 console.log('PASS abandoned checkout that was actually paid is honoured');
}finally{await db.close();}
