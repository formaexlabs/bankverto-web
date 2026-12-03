process.on('uncaughtException',error=>{console.error(error.message);process.exit(1)});
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid',true),'')::uuid $$;
create table public.workspaces(id uuid primary key,owner_id uuid,workspace_type text,created_at timestamptz default now());
create table public.transaction_links(debit_id uuid,kind text);
create table public.transactions(id uuid primary key default gen_random_uuid(),workspace_id uuid,direction text,amount numeric,currency text,transaction_date date,statement_sequence int,merchant_name text,description text,merchant_raw text,subscription boolean default false,recurring boolean default false,transaction_type text,transaction_label text,recurring_classification_manual boolean default false);
grant usage on schema public,auth to anon,authenticated,service_role;
grant select on all tables in schema public to authenticated;
grant execute on function auth.uid() to anon,authenticated,service_role;`);
const migration=fs.readFileSync('database/supabase/migrations/'+fs.readdirSync('database/supabase/migrations').find(n=>n.endsWith('_subscription_suppressions_and_ai_account_usage.sql')),'utf8');
await db.exec(migration);
await db.exec(migration); // must be re-runnable
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',W='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',V='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
await db.query(`insert into auth.users values($1),($2)`,[A,B]);
await db.query(`insert into workspaces values($1,$2,'personal'),($3,$4,'personal')`,[W,A,V,B]);
for(const [ws,month] of [[W,'2026-08-05'],[W,'2026-09-05'],[W,'2026-10-05'],[V,'2026-10-05']])
  await db.query(`insert into transactions(workspace_id,direction,amount,currency,transaction_date,merchant_name,subscription) values($1,'debit',199,'INR',$2,'Netflix India',true)`,[ws,month]);
const insights=async uid=>{await db.exec(`reset role;set role authenticated;set request.uid='${uid}'`);const r=(await db.query('select merchant_name from get_personal_recurring_insights()')).rows;return r.map(x=>x.merchant_name)};
assert.deepEqual(await insights(A),['Netflix India']);
// Revoke hides it for the owner only, regardless of case/punctuation.
await db.exec(`set request.uid='${A}'`);
assert.equal((await db.query(`select revoke_personal_subscription('  NETFLIX  india!! ','not mine') ok`)).rows[0].ok,true);
assert.deepEqual(await insights(A),[]);
assert.deepEqual(await insights(B),['Netflix India']);
// Direct writes are not possible; reads are owner-only.
await db.exec(`set request.uid='${A}'`);
await assert.rejects(db.query(`insert into user_subscription_suppressions(user_id,merchant_pattern_key) values('${A}','x')`),/permission denied/);
await assert.rejects(db.query(`delete from user_subscription_suppressions`),/permission denied/);
assert.equal((await db.query('select count(*)::int n from user_subscription_suppressions')).rows[0].n,1);
await db.exec(`set request.uid='${B}'`);
assert.equal((await db.query('select count(*)::int n from user_subscription_suppressions')).rows[0].n,0);
// Anonymous callers and blank names are rejected.
await db.exec(`reset role;set role anon;reset request.uid`);
await assert.rejects(db.query(`select revoke_personal_subscription('x')`),/permission denied/);
await db.exec(`reset role;set role authenticated;set request.uid='${A}'`);
await assert.rejects(db.query(`select revoke_personal_subscription('!!!')`),/invalid_merchant/);
// Restore brings it back.
assert.equal((await db.query(`select restore_personal_subscription('netflix india') ok`)).rows[0].ok,true);
assert.deepEqual(await insights(A),['Netflix India']);
// Neuron meters are service-only and add up per slot and UTC day.
await db.exec('reset role;set role authenticated');
await assert.rejects(db.query(`select record_provider_neurons('vision',10)`),/permission denied/);
await assert.rejects(db.query('select * from provider_rate_limit'),/permission denied/);
await db.exec('reset role;set role service_role');
assert.equal((await db.query(`select record_provider_neurons('vision',38) n`)).rows[0].n,38);
assert.equal((await db.query(`select record_provider_neurons('vision',38) n`)).rows[0].n,76);
assert.equal((await db.query(`select record_provider_neurons('semantic',75) n`)).rows[0].n,75);
assert.equal((await db.query(`select get_provider_neurons('vision') n`)).rows[0].n,76);
await assert.rejects(db.query(`select record_provider_neurons('other',1)`),/invalid_usage/);
await assert.rejects(db.query(`select record_provider_neurons('vision',-1)`),/invalid_usage/);
await db.close();console.log('PASS subscription revoke/restore isolation, owner-only RLS and per-account Neuron metering');
