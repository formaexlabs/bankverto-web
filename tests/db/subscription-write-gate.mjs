import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// Real table definitions, old functions and has_plan_feature, then the write-gate migration on top.
const read = name => readFileSync(`database/supabase/migrations/${name}`, 'utf8');
const between = (text, from, to) => {
  const start = text.indexOf(from), end = text.indexOf(to, start);
  assert(start >= 0 && end > start, `found ${from}`);
  return text.slice(start, end);
};
const tables = between(read('20261204000000_unified_v3_humanization_and_subscriptions.sql'),
  'CREATE TABLE IF NOT EXISTS public.recurring_subscriptions', 'CREATE OR REPLACE FUNCTION public.get_personal_recurring_insights');
const hasPlanFeature = between(read('20260928185655_durable_usage_and_access.sql'),
  'create or replace function public.has_plan_feature', 'create or replace function public.get_monthly_personal_usage');
const migration = read('20261222131713_tally_export_entitlement_and_subscription_write_gate.sql');

const U = {paid: '11111111-1111-4111-8111-111111111111', free: '22222222-2222-4222-8222-222222222222', admin: '33333333-3333-4333-8333-333333333333'};
const W = {paid: 'aaaaaaaa-1111-4111-8111-111111111111', free: 'aaaaaaaa-2222-4222-8222-222222222222', admin: 'aaaaaaaa-3333-4333-8333-333333333333'};
const db = new PGlite();
const as = async name => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${U[name]}',false), set_config('test.admin','${name === 'admin' ? 1 : 0}',false); set role authenticated;`);
};
const stop = (workspace, {id = null, key = 'NETFLIX', amount = 649} = {}) =>
  db.query('select stop_personal_subscription($1,$2,$3,$4,$5,$6,$7,$8,$9) id', [workspace, id, key, 'Netflix', amount, 'INR', '2026-12-01', null, 'unused']);
const resume = (workspace, id) => db.query('select resume_personal_subscription($1,$2)', [workspace, id]);
const count = async table => { await db.exec('reset role'); return Number((await db.query(`select count(*) n from ${table}`)).rows[0].n); };

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    create table billing_plans(id uuid primary key default gen_random_uuid(), code text unique, family text, features jsonb, updated_at timestamptz);
    create table workspaces(id uuid primary key, workspace_type text, owner_id uuid, plan_code text);
    create table financial_accounts(id uuid primary key);
    create table audit_logs(workspace_id uuid, actor_id uuid, action text, entity_type text, entity_id uuid, metadata jsonb);
    create function public.is_workspace_member(w uuid) returns boolean language sql stable security definer as $$ select exists(select 1 from public.workspaces where id=w and owner_id=auth.uid()) $$;
    create function public.is_admin() returns boolean language sql stable security definer as $$ select coalesce(current_setting('test.admin',true),'0')='1' $$;
    create function public.effective_workspace_plan(w uuid) returns uuid language sql stable security definer as $$ select p.id from public.billing_plans p join public.workspaces x on x.plan_code=p.code where x.id=w $$;
    insert into billing_plans(code,family,features) values ('personal_free','personal','[]'),('personal_plus','personal','["subscription_calendar"]');
  `);
  for (const name of Object.keys(U)) {
    await db.query('insert into auth.users values ($1)', [U[name]]);
    await db.query("insert into workspaces values ($1,'personal',$2,$3)", [W[name], U[name], name === 'paid' ? 'personal_plus' : 'personal_free']);
  }
  await db.exec(tables);
  await db.exec(hasPlanFeature);
  // Production-only overload.
  await db.exec(`create function public.revoke_personal_subscription(p_merchant_name text, p_reason text default null) returns boolean language sql security definer as $$ select true $$;
    grant execute on function public.revoke_personal_subscription(text,text) to authenticated;`);
  await db.exec(migration);
  await db.exec(migration);

  await as('free');
  await assert.rejects(stop(W.free), /plan_required/, 'free user cannot call the RPC directly');
  await assert.rejects(stop(W.paid), /workspace_access_denied/, 'cannot borrow a paid workspace');
  await assert.rejects(db.query("select revoke_personal_subscription('Netflix'::text,null::text)"), /permission denied/);
  await assert.rejects(db.query('select revoke_personal_subscription($1::uuid,null::text)', [W.free]), /permission denied/);
  await assert.rejects(db.query('select restore_personal_subscription($1::uuid)', [W.free]), /permission denied/);
  await assert.rejects(db.query('delete from user_subscription_suppressions'), /permission denied/);
  assert.equal(await count('recurring_subscriptions'), 0);
  assert.equal(await count('user_subscription_suppressions'), 0);

  await as('paid');
  await assert.rejects(db.query('insert into recurring_subscriptions(user_id) values ($1)', [U.paid]), /permission denied/, 'no direct writes');
  await assert.rejects(stop(W.paid, {key: '  '}), /invalid_subscription/);
  await assert.rejects(stop(W.paid, {amount: -1}), /invalid_subscription/);
  await assert.rejects(stop(W.paid, {amount: 'NaN'}), /invalid_subscription/);
  const id = (await stop(W.paid)).rows[0].id;
  assert(id, 'paid user stops an unsaved detected row');
  assert.equal((await stop(W.paid)).rows[0].id, id, 'repeating reuses the row');
  assert.deepEqual((await db.query('select status, workspace_id from recurring_subscriptions')).rows, [{status: 'revoked', workspace_id: W.paid}]);
  assert.equal(await count('user_subscription_suppressions'), 1);
  assert.equal(await count('audit_logs'), 2);

  await as('free');
  await assert.rejects(resume(W.free, id), /plan_required/);
  await as('admin');
  await assert.rejects(resume(W.admin, id), /subscription_not_found/, "admin cannot touch another user's row");
  await assert.rejects(stop(W.admin, {id}), /subscription_not_found/);
  assert((await stop(W.admin)).rows[0].id, 'admin stops an unsaved row in their own workspace');

  await as('paid');
  await resume(W.paid, id);
  assert.equal((await db.query('select status from recurring_subscriptions')).rows[0].status, 'active');
  assert.equal((await db.query('select count(*)::int n from user_subscription_suppressions')).rows[0].n, 0);
  await stop(W.paid, {id});
  assert.equal((await db.query('select status from recurring_subscriptions')).rows[0].status, 'revoked');

  await db.exec('reset role; set role anon');
  await assert.rejects(stop(W.paid), /permission denied/);
  console.log('PASS subscription writes are entitlement-gated in the database');
} finally {
  await db.close();
}
