import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (name) => readFileSync(`database/supabase/migrations/${name}`, "utf8");
const between = (text, from, to) => {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start);
  assert(start >= 0 && end > start, `found ${from}`);
  return text.slice(start, end);
};

const tables = between(
  read("20261204000000_unified_v3_humanization_and_subscriptions.sql"),
  "CREATE TABLE IF NOT EXISTS public.recurring_subscriptions",
  "CREATE OR REPLACE FUNCTION public.get_personal_recurring_insights",
);
const hasPlanFeature = between(
  read("20260928185655_durable_usage_and_access.sql"),
  "create or replace function public.has_plan_feature",
  "create or replace function public.get_monthly_personal_usage",
);
const writeGate = read("20261222131713_tally_export_entitlement_and_subscription_write_gate.sql");
const assisted = read("20261225123000_assisted_subscription_cancellation.sql");

const U = {
  paid: "11111111-1111-4111-8111-111111111111",
  free: "22222222-2222-4222-8222-222222222222",
};
const W = {
  paid: "aaaaaaaa-1111-4111-8111-111111111111",
  free: "aaaaaaaa-2222-4222-8222-222222222222",
};
const ACC = {
  a: "bbbbbbbb-1111-4111-8111-111111111111",
  b: "bbbbbbbb-2222-4222-8222-222222222222",
};

const db = new PGlite();
const as = async (name) => {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub','${U[name]}',false); set role authenticated;`,
  );
};

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    create table billing_plans(id uuid primary key default gen_random_uuid(), code text unique, family text, features jsonb, updated_at timestamptz);
    create table workspaces(id uuid primary key, workspace_type text, owner_id uuid, plan_code text);
    create table financial_accounts(id uuid primary key, workspace_id uuid, active boolean default true);
    create table audit_logs(workspace_id uuid, actor_id uuid, action text, entity_type text, entity_id uuid, metadata jsonb);
    create table documents(id uuid primary key default gen_random_uuid(), workspace_id uuid, financial_account_id uuid, status text, review_period_end date);
    create table transactions(
      id uuid primary key default gen_random_uuid(),
      workspace_id uuid,
      direction text,
      amount numeric,
      currency text,
      transaction_date date,
      counterparty_name text,
      merchant_name text,
      description text,
      merchant_raw text
    );
    grant select on documents, transactions, financial_accounts to authenticated;
    create function public.is_workspace_member(w uuid) returns boolean language sql stable security definer as $$ select exists(select 1 from public.workspaces where id=w and owner_id=auth.uid()) $$;
    create function public.is_admin() returns boolean language sql stable security definer as $$ select false $$;
    create function public.effective_workspace_plan(w uuid) returns uuid language sql stable security definer as $$ select p.id from public.billing_plans p join public.workspaces x on x.plan_code=p.code where x.id=w $$;
    insert into billing_plans(code,family,features) values ('personal_free','personal','[]'),('personal_plus','personal','["subscription_calendar"]');
  `);
  for (const name of Object.keys(U)) {
    await db.query("insert into auth.users values ($1)", [U[name]]);
    await db.query("insert into workspaces values ($1,'personal',$2,$3)", [
      W[name],
      U[name],
      name === "paid" ? "personal_plus" : "personal_free",
    ]);
  }
  await db.exec(tables);
  await db.exec(hasPlanFeature);
  await db.exec(writeGate);
  await db.exec(assisted);
  await db.exec(assisted); // idempotent re-run

  // Paywall checks
  await as("free");
  await assert.rejects(
    db.query(
      "select mark_personal_subscription_cancel_started($1,null,'NETFLIX','Netflix','monthly',649,'INR','2026-12-01','UPI AutoPay','2026-12-31','subscription',null)",
      [W.free],
    ),
    /plan_required/,
  );
  await assert.rejects(
    db.query(
      "select mark_personal_subscription_cancel_started($1,null,'NETFLIX','Netflix','monthly',649,'INR','2026-12-01','UPI AutoPay','2026-12-31','subscription',null)",
      [W.paid],
    ),
    /workspace_access_denied/,
  );

  // Mark cancel started for paid user
  await as("paid");
  const subId = (
    await db.query(
      "select mark_personal_subscription_cancel_started($1,null,'NETFLIX','Netflix','monthly',649,'INR','2026-12-01','UPI AutoPay','2026-12-31','unknown_recurring',null) id",
      [W.paid],
    )
  ).rows[0].id;
  assert(subId);

  // Re-calling with NULL classification preserves existing classification and clears revoked_at
  await db.exec("reset role");
  await db.query("update recurring_subscriptions set status='revoked', revoked_at=now() where id=$1", [subId]);
  await as("paid");
  await db.query(
    "select mark_personal_subscription_cancel_started($1,$2,null,null,null,null,null,null,null,null,null,null)",
    [W.paid, subId],
  );
  const subRow = (
    await db.query(
      "select status, revoked_at, expected_end_date::text, classification from recurring_subscriptions where id=$1",
      [subId],
    )
  ).rows[0];
  assert.deepEqual(subRow, {
    status: "cancel_requested",
    revoked_at: null,
    expected_end_date: "2026-12-31",
    classification: "unknown_recurring",
  });

  // Short key (< 3 chars) must NOT trigger false charged_again
  const shortId = (
    await db.query(
      "select mark_personal_subscription_cancel_started($1,null,'AI','AI','monthly',99,'INR','2026-12-01','Recurring debit','2026-12-31','unknown_recurring',null) id",
      [W.paid],
    )
  ).rows[0].id;
  await db.exec("reset role");
  await db.query("update recurring_subscriptions set cancel_requested_at='2026-12-10T05:00:00Z' where id in ($1,$2)", [subId, shortId]);
  await db.query(
    "insert into transactions(workspace_id,direction,amount,currency,transaction_date,counterparty_name,description) values ($1,'debit',99,'INR','2027-01-03','Razorpay','Paid to AI Tools')",
    [W.paid],
  );

  // Single-account workspace: completed statement covering 1 full cycle past expected_end_date promotes to verified_stopped
  await db.query("insert into financial_accounts(id,workspace_id,active) values ($1,$2,true)", [ACC.a, W.paid]);
  await db.query("insert into documents(workspace_id,financial_account_id,status,review_period_end) values ($1,$2,'completed','2027-02-05')", [W.paid, ACC.a]);
  await as("paid");
  await db.query("select reconcile_personal_subscription_statuses($1)", [W.paid]);
  assert.equal((await db.query("select status from recurring_subscriptions where id=$1", [subId])).rows[0].status, "verified_stopped");
  assert.equal((await db.query("select status from recurring_subscriptions where id=$1", [shortId])).rows[0].status, "verified_stopped", "short key was not falsely marked charged_again");

  // Multi-account safety: statement for Account B must NOT mark Account A's or unlinked subscription verified_stopped
  await db.exec("reset role");
  await db.query("insert into financial_accounts(id,workspace_id,active) values ($1,$2,true)", [ACC.b, W.paid]);
  await db.query("delete from documents where workspace_id=$1", [W.paid]);
  await db.query("insert into documents(workspace_id,financial_account_id,status,review_period_end) values ($1,$2,'completed','2027-03-01')", [W.paid, ACC.b]);
  await db.query("update recurring_subscriptions set status='cancel_requested', verified_stopped_at=null, account_id=$2 where id=$1", [subId, ACC.a]);
  await db.query("update recurring_subscriptions set status='cancel_requested', verified_stopped_at=null, account_id=null where id=$1", [shortId]);

  await as("paid");
  assert.equal((await db.query("select reconcile_personal_subscription_statuses($1) n", [W.paid])).rows[0].n, 0);
  assert.equal((await db.query("select status from recurring_subscriptions where id=$1", [subId])).rows[0].status, "cancel_requested", "linked account A ignores account B statement");
  assert.equal((await db.query("select status from recurring_subscriptions where id=$1", [shortId])).rows[0].status, "cancel_requested", "unlinked row skips auto verified_stopped when multiple active accounts exist");

  // Gateway counterparty + merchant in description MUST trigger charged_again (even across token boundaries)
  await db.exec("reset role");
  await db.query(
    "insert into transactions(workspace_id,direction,amount,currency,transaction_date,counterparty_name,description) values ($1,'debit',649,'INR','2027-01-05','Razorpay Payments','UPI/AUTOPAY/NETFLIX INDIA/REF123')",
    [W.paid],
  );
  await as("paid");
  assert.equal((await db.query("select reconcile_personal_subscription_statuses($1) n", [W.paid])).rows[0].n, 1);
  const afterDebit = (await db.query("select status, charged_again_at::text from recurring_subscriptions where id=$1", [subId])).rows[0];
  assert.deepEqual(afterDebit, { status: "charged_again", charged_again_at: "2027-01-05" });

  // Token boundary safety: substring inside a larger word must NOT trigger charged_again
  await db.exec("reset role");
  await db.query("delete from transactions where workspace_id=$1", [W.paid]);
  await db.query("update recurring_subscriptions set status='cancel_requested', charged_again_at=null where id=$1", [subId]);
  await db.query(
    "insert into transactions(workspace_id,direction,amount,currency,transaction_date,counterparty_name,description) values ($1,'debit',649,'INR','2027-01-06','MyNetflixShop','PURCHASE')",
    [W.paid],
  );
  await as("paid");
  assert.equal((await db.query("select reconcile_personal_subscription_statuses($1) n", [W.paid])).rows[0].n, 0, "substring inside another token does not match");

  // Resume clears cancellation tracking fields
  await db.query("select resume_personal_subscription($1,$2)", [W.paid, subId]);
  const resumed = (
    await db.query(
      "select status, cancel_requested_at, expected_end_date, verified_stopped_at, charged_again_at from recurring_subscriptions where id=$1",
      [subId],
    )
  ).rows[0];
  assert.deepEqual(resumed, {
    status: "active",
    cancel_requested_at: null,
    expected_end_date: null,
    verified_stopped_at: null,
    charged_again_at: null,
  });

  // Anon refused
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select reconcile_personal_subscription_statuses($1)", [W.paid]), /permission denied/);

  console.log("PASS assisted cancellation tightened matching, multi-account safety, and paywall enforcement");
} finally {
  await db.close();
}
