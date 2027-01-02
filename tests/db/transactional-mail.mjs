import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
try{
 await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create table public.billing_plans(id uuid primary key,name text,amount_inr_paise bigint);
 create table public.subscriptions(id uuid primary key,user_id uuid,plan_id uuid,status text);`);
 await db.exec(await readFile(new URL('../../database/supabase/migrations/20261024210656_branded_transactional_notifications.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../database/supabase/migrations/20270102161958_transactional_emails_error_columns.sql',import.meta.url),'utf8'));
 const uid='00000000-0000-0000-0000-000000000001';
 const pid='00000000-0000-0000-0000-000000000002';
 const sid='00000000-0000-0000-0000-000000000003';
 await db.query('insert into auth.users values ($1,$2,null)',[uid,'synthetic@example.invalid']);
 const count=async()=>Number((await db.query('select count(*) as n from transactional_emails')).rows[0].n);
 assert.equal(await count(),0,'Unconfirmed accounts receive no welcome mail');
 await db.query('update auth.users set email_confirmed_at=now() where id=$1',[uid]);
 await db.query('update auth.users set email_confirmed_at=now() where id=$1',[uid]);
 assert.equal(await count(),1,'Confirmation is deduplicated');
 await db.query('insert into billing_plans values ($1,$2,19900)',[pid,'Plus']);
 await db.query('insert into subscriptions values ($1,$2,$3,$4)',[sid,uid,pid,'created']);
 assert.equal(await count(),1,'Checkout reservation does not send activation mail');
 await db.query('update subscriptions set status=$1 where id=$2',['active',sid]);
 await db.query('update subscriptions set status=$1 where id=$2',['active',sid]);
 assert.equal(await count(),2,'Subscription replay sends one message');
 const rows=(await db.query('select * from claim_transactional_emails($1)',[uid])).rows;
 assert.equal(rows.length,2);
 assert.equal((await db.query('select * from claim_transactional_emails($1)',[uid])).rows.length,0,'Active lease prevents concurrent sends');
 await db.query('select complete_transactional_email($1,$2,$3)',[rows[0].id,sid,'wrong-worker']);
 assert.equal((await db.query('select sent_at from transactional_emails where id=$1',[rows[0].id])).rows[0].sent_at,null);
 await db.query('select complete_transactional_email($1,$2,$3)',[rows[0].id,rows[0].lease_token,'provider-receipt']);
 assert.deepEqual((await db.query('select recipient,plan_name from transactional_emails where id=$1',[rows[0].id])).rows[0],{recipient:null,plan_name:null});
 await db.exec("update transactional_emails set lease_until=now()-interval '1 minute' where sent_at is null");
 assert.equal((await db.query('select * from claim_transactional_emails(null)')).rows.length,1,'Expired lease retries');
 await db.exec("update transactional_emails set lease_until=null,created_at=now()-interval '24 hours' where sent_at is null");
 assert.equal((await db.query('select * from claim_transactional_emails(null)')).rows.length,0,'Uncertain send cannot duplicate beyond provider idempotency window');
 for(const role of ['anon','authenticated']){
  const result=(await db.query(`select has_table_privilege($1,'public.transactional_emails','SELECT') as can_read,
   has_function_privilege($1,'public.claim_transactional_emails(uuid)','EXECUTE') as can_claim`,[role])).rows[0];
  assert.deepEqual(result,{can_read:false,can_claim:false});
 }
 console.log('PASS confirmation, activation, replay, lease fencing, retries, privacy and service-only access');
}finally{await db.close()}
