import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';

const db = new PGlite();
try {
 await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create table profiles(id uuid primary key,role text);
  create table workspaces(id uuid primary key,owner_id uuid,workspace_type text,created_at timestamptz default now());
  create table workspace_members(workspace_id uuid,user_id uuid);
  create table billing_plans(id uuid primary key,code text,name text,family text,upload_limit integer,active boolean);
  create table subscriptions(plan_id uuid,user_id uuid,workspace_id uuid,status text,current_period_end timestamptz,created_at timestamptz default now());
  create table document_usage(document_id uuid primary key,workspace_id uuid,user_id uuid,period_start date,quota_reset_at timestamptz);
  create table documents(id uuid primary key,workspace_id uuid,uploaded_by uuid,created_at timestamptz,page_count integer);
  create function is_workspace_member(wid uuid) returns boolean language sql stable as $$select exists(select 1 from workspaces where id=wid and owner_id=auth.uid()) or exists(select 1 from workspace_members where workspace_id=wid and user_id=auth.uid())$$;
 `);
 const base = fs.readFileSync('database/supabase/migrations/20260928185655_durable_usage_and_access.sql','utf8');
 await db.exec(base.slice(base.indexOf('create function public.effective_workspace_plan('),base.indexOf('create or replace function public.current_personal_plan(')));
 await db.exec(fs.readFileSync('tests/db/fixtures/functions/enforce_document_upload_quota.sql','utf8'));
 await db.exec('create trigger upload_quota before insert on documents for each row execute function enforce_document_upload_quota()');
 const migration = fs.readdirSync('database/supabase/migrations').find(name=>name.endsWith('_statement_upload_allowance.sql'));
 await db.exec(fs.readFileSync('database/supabase/migrations/'+migration,'utf8'));
 const owner=randomUUID(),other=randomUUID(),member=randomUUID();
 const personal=randomUUID(),practice=randomUUID(),sibling=randomUUID(),paid=randomUUID(),foreign=randomUUID();
 const plans={personal_free:randomUUID(),personal_pro_annual:randomUUID(),ca_free:randomUUID(),ca_solo:randomUUID(),ca_enterprise:randomUUID()};
 for(const [code,id] of Object.entries(plans)) {
  await db.query('insert into billing_plans values($1,$2,$3,$4,$5,true)',[id,code,code,code.startsWith('ca_')?'ca':'personal',code==='ca_enterprise'?null:code==='personal_pro_annual'?40:code==='ca_solo'?50:2]);
 }
 for(const user of [owner,other,member])await db.query("insert into profiles values($1,'user')",[user]);
 for(const [id,user,type] of [[personal,owner,'personal'],[practice,owner,'ca'],[sibling,owner,'ca'],[paid,owner,'ca'],[foreign,other,'ca']]) {
  await db.query('insert into workspaces(id,owner_id,workspace_type) values($1,$2,$3)',[id,user,type]);
 }
 await db.query("insert into subscriptions(plan_id,user_id,workspace_id,status,current_period_end) values($1,$2,$3,'active',now()+interval '1 year')",[plans.ca_solo,owner,paid]);
 const login=async user=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 const balance=async workspace=>(await db.query('select get_statement_upload_allowance($1) result',[workspace])).rows[0].result;
 const upload=async workspace=>db.query('insert into documents(id,workspace_id,uploaded_by) values($1,$2,$3)',[randomUUID(),workspace,owner]);
 await login(owner);
 assert.equal((await balance(personal)).uploadsRemaining,2);
 await upload(practice);await upload(paid);await upload(personal);
 assert.equal((await balance(personal)).uploadsRemaining,1,'CA usage is separate from Personal');
 assert.equal((await balance(sibling)).uploadsRemaining,1,'CA Free shares usage across free practices, excluding paid practices');
 assert.equal((await balance(paid)).uploadsRemaining,49,'paid CA counts only its own workspace');
 await upload(sibling);
 assert.equal((await balance(practice)).uploadsRemaining,0);
 await assert.rejects(upload(practice),/monthly_upload_limit_reached/,'displayed zero matches the actual insert gate');
 await db.exec('delete from documents');
 assert.equal((await balance(practice)).uploadsRemaining,0,'deleting sources does not refund usage');
 await db.query('update document_usage set quota_reset_at=now() where workspace_id=$1',[sibling]);
 assert.equal((await balance(practice)).uploadsRemaining,1,'waived usage is excluded');
 await db.query("insert into document_usage values($1,$2,$3,(date_trunc('month',now())-interval '1 month')::date,null)",[randomUUID(),practice,owner]);
 assert.equal((await balance(practice)).uploadsRemaining,1,'previous months are excluded');
 await db.query("insert into subscriptions(plan_id,user_id,status,current_period_end) values($1,$2,'active',now()+interval '1 year')",[plans.personal_pro_annual,owner]);
 assert.equal((await balance(personal)).uploadsRemaining,39,'annual paid entitlements use the effective monthly cap');
 await db.query("update subscriptions set status='cancelled' where plan_id=$1",[plans.personal_pro_annual]);
 assert.equal((await balance(personal)).uploadsRemaining,1,'expired or cancelled subscriptions fall back to Free');
 await assert.rejects(balance(foreign),/workspace_access_denied/);
 await assert.rejects(balance(randomUUID()),/workspace_access_denied/);
 await db.query('insert into workspace_members values($1,$2)',[practice,member]);
 await db.query('insert into workspace_members values($1,$2)',[personal,member]);
 await login(member);
 assert.equal((await balance(practice)).uploadsRemaining,1,'members see the owner-scoped free CA balance');
 await assert.rejects(balance(personal),/workspace_access_denied/,'personal ownership cannot be bypassed with membership');
 await login('');await assert.rejects(balance(personal),/authentication_required/);
 await db.exec('set role anon');await assert.rejects(balance(personal),/permission denied/);await db.exec('reset role');
 await login(owner);
 await db.query("update profiles set role='admin' where id=$1",[owner]);
 assert.equal((await balance(personal)).uploadLimit,null,'existing administrator exemption is represented explicitly');
 assert.equal((await balance(personal)).uploadsRemaining,null);
 await db.query("update profiles set role='user' where id=$1",[owner]);
 await db.query('update subscriptions set plan_id=$1 where workspace_id=$2',[plans.ca_enterprise,paid]);
 assert.equal((await balance(paid)).uploadsRemaining,null,'catalog null cap remains distinct from unavailable data');
 console.log('PASS upload balances match quota enforcement, shared CA Free scope, annual/cancelled plans, month/reset/deletion behavior and access control');
} finally {await db.close();}
