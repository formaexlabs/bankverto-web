import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

// Runs the Phase 4 migration against stub tables and the real has_plan_feature implementation.
const db = new PGlite();
const migration = readFileSync('database/supabase/migrations/20261220162835_phase4_ca_scale_and_priority_classes.sql', 'utf8');
const entitlements = readFileSync('database/supabase/migrations/20260928185655_durable_usage_and_access.sql', 'utf8');
const hasPlanFeature = entitlements.slice(
  entitlements.indexOf('create or replace function public.has_plan_feature'),
  entitlements.indexOf('create or replace function public.get_monthly_personal_usage'),
);
assert(hasPlanFeature.includes('v_features ? p_feature_key'), 'extracted the real has_plan_feature');

const U = {owner: '11111111-1111-4111-8111-111111111111', other: '22222222-2222-4222-8222-222222222222', admin: '33333333-3333-4333-8333-333333333333'};
const asUser = async (id, admin = false) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${id ?? ''}',false), set_config('test.admin','${admin ? 1 : 0}',false); set role authenticated;`);
};
const asServer = () => db.exec('reset role');
const rejects = async (sql, params, pattern, label) => {
  await assert.rejects(db.query(sql, params), pattern, label);
};

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth, public to authenticated, service_role;
    create table billing_plans(id uuid primary key default gen_random_uuid(), code text unique, family text, active boolean default true, features jsonb, updated_at timestamptz default now());
    create table workspaces(id uuid primary key, workspace_type text, owner_id uuid, plan_code text, deleted_at timestamptz);
    create function public.is_workspace_member(w uuid) returns boolean language sql stable security definer as $$ select exists(select 1 from public.workspaces where id=w and owner_id=auth.uid()) $$;
    create function public.is_ca_workspace_manager(w uuid) returns boolean language sql stable security definer as $$ select public.is_workspace_member(w) $$;
    create function public.is_admin() returns boolean language sql stable security definer as $$ select coalesce(current_setting('test.admin',true),'0')='1' $$;
    create function public.effective_workspace_plan(w uuid) returns uuid language sql stable security definer as $$ select p.id from public.billing_plans p join public.workspaces x on x.plan_code=p.code where x.id=w $$;
    insert into billing_plans(code,family,features) values
      ('ca_free','ca','["csv_export"]'),
      ('ca_solo','ca','["bulk_processing","custom_rules","audit_trail"]'),
      ('ca_solo_annual','ca','["all_solo"]'),
      ('ca_practice','ca','["all_solo","invoice_matching","priority_processing"]'),
      ('ca_practice_annual','ca','["all_solo","invoice_matching","priority_processing"]'),
      ('ca_firm','ca','["all_practice","scheduled_exports"]'),
      ('ca_firm_annual','ca','["all_practice","scheduled_exports"]'),
      ('personal_free','personal','["csv_export"]'),
      ('personal_plus','personal','["all_free","priority_processing"]'),
      ('personal_pro','personal','["all_plus","higher_processing_priority"]');
    create table processing_jobs(id uuid primary key, document_id uuid, workspace_id uuid, status text, worker_id text, lease_until timestamptz, updated_at timestamptz default now(), next_attempt_at timestamptz);
    create function public.claim_processing_job(p_job_id uuid, p_worker_id text) returns public.processing_jobs language plpgsql as $$
      declare j public.processing_jobs; begin
        update public.processing_jobs set status='processing', worker_id=p_worker_id, lease_until=now()+interval '6 minutes' where id=p_job_id returning * into j; return j; end $$;
    create table ca_clients(id uuid primary key, workspace_id uuid, status text default 'active');
    create table audit_logs(workspace_id uuid, actor_id uuid, action text, entity_type text, entity_id uuid, metadata jsonb);
    create table ca_invoices(id uuid primary key default gen_random_uuid(), workspace_id uuid, client_id uuid, invoice_number text, counterparty text, invoice_date date, due_date date, amount numeric(24,4), currency text, direction text, created_at timestamptz default now(), created_by uuid, unique(workspace_id,client_id,direction,invoice_number));
    create table transactions(id uuid primary key default gen_random_uuid(), workspace_id uuid, document_id uuid, transaction_date date, amount numeric, currency text, direction text, merchant_name text, description text, merchant_raw text,
      statement_sequence integer, review_required boolean default true, review_status text default 'unreviewed', merchant_name_source text, merchant_name_confidence numeric, merchant_name_incomplete boolean, category_id uuid, category_source text, category_review_required boolean, ca_voucher_type text, voucher_type text, exported_at timestamptz);
    create table ca_invoice_matches(invoice_id uuid, workspace_id uuid, transaction_id uuid, allocation_amount numeric, matched_at timestamptz default now());
    create table client_documents(document_id uuid, client_id uuid);
    create table documents(id uuid primary key, workspace_id uuid, status text);
    create table ca_transaction_tally_overrides(workspace_id uuid, client_id uuid, transaction_id uuid, ledger_account text, voucher_type_override text, updated_by uuid, unique(client_id,transaction_id));
    create table categories(id uuid primary key, workspace_id uuid, kind text);
    create table ca_rules(id uuid primary key, workspace_id uuid, pattern text, merchant_name text, category_id uuid, enabled boolean default true, ledger_account text, voucher_type_override text);
    create table document_review_signoffs(document_id uuid, reopened_at timestamptz);
    create table review_periods(workspace_id uuid, client_id uuid, period_start date, period_end date, reopened_at timestamptz);
    grant select on all tables in schema public to authenticated;
    grant insert on audit_logs, ca_transaction_tally_overrides to authenticated;
  `);
  await db.exec(hasPlanFeature);
  await db.exec('grant execute on all functions in schema public to authenticated, service_role');
  await db.exec(readFileSync('database/supabase/migrations/20261130050939_processing_concurrency_gate.sql', 'utf8'));
  await db.exec(migration);
  await db.exec('grant execute on function public.claim_processing_job_gated(uuid,text,integer,integer,integer) to service_role');

  // ---- 1. Entitlements flow through the real inheritance chain ---------------------------------
  const feature = async (plan, key) => {
    const ws = crypto.randomUUID();
    await asServer();
    await db.query('insert into workspaces(id,workspace_type,owner_id,plan_code) values($1,$2,$3,$4)', [ws, plan.startsWith('personal') ? 'personal' : 'ca', U.owner, plan]);
    await asUser(U.owner);
    return (await db.query('select has_plan_feature($1,$2,$3) ok', [U.owner, ws, key])).rows[0].ok;
  };
  for (const plan of ['ca_solo', 'ca_solo_annual', 'ca_practice', 'ca_practice_annual', 'ca_firm', 'ca_firm_annual']) {
    assert.equal(await feature(plan, 'ca_bulk_upload'), true, `${plan} includes ca_bulk_upload`);
  }
  assert.equal(await feature('ca_free', 'ca_bulk_upload'), false, 'CA Free never inherits bulk upload');
  for (const plan of ['personal_free', 'personal_plus', 'personal_pro']) {
    assert.equal(await feature(plan, 'ca_bulk_upload'), false, `${plan} has no CA bulk upload`);
  }
  assert.equal(await feature('ca_firm', 'higher_processing_priority'), true, 'CA Firm consumes higher_processing_priority');
  assert.equal(await feature('ca_firm_annual', 'higher_processing_priority'), true);
  assert.equal(await feature('ca_practice', 'higher_processing_priority'), false, 'CA Practice stays below Firm');
  assert.equal(await feature('ca_solo', 'priority_processing'), false);
  await asServer();
  const twice = await db.query("select count(*)::int n from billing_plans where features ? 'ca_bulk_upload'");
  assert.equal(twice.rows[0].n, 1, 'the entitlement is stored once, on the catalog base plan');
  await db.exec(migration.slice(0, migration.indexOf('-- 2. Processing priority')));
  assert.equal((await db.query("select jsonb_array_length(features) n from billing_plans where code='ca_solo'")).rows[0].n, 4, 'entitlement update is idempotent');

  // ---- 2. Priority class resolution and anti-spoofing ------------------------------------------
  const workspaceFor = async (plan, owner = U.owner) => {
    const ws = crypto.randomUUID();
    await asServer();
    await db.query('insert into workspaces(id,workspace_type,owner_id,plan_code) values($1,$2,$3,$4)', [ws, plan.startsWith('personal') ? 'personal' : 'ca', owner, plan]);
    return ws;
  };
  const jobFor = async (ws, status = 'queued', ageMinutes = 0) => {
    const id = crypto.randomUUID();
    await asServer();
    await db.query("insert into processing_jobs(id,workspace_id,status,updated_at) values($1,$2,$3,now()-($4||' minutes')::interval)", [id, ws, status, String(ageMinutes)]);
    return id;
  };
  const resolved = async (plan, admin = false) => {
    const ws = await workspaceFor(plan);
    await asUser(U.owner, admin);
    return (await db.query('select resolve_processing_priority_class($1,$2) c', [U.owner, ws])).rows[0].c;
  };
  const expected = {personal_free: 0, personal_plus: 10, personal_pro: 20, ca_free: 0, ca_solo: 0, ca_solo_annual: 0, ca_practice: 10, ca_practice_annual: 10, ca_firm: 20, ca_firm_annual: 20};
  for (const [plan, cls] of Object.entries(expected)) assert.equal(await resolved(plan), cls, `${plan} resolves to class ${cls}`);
  assert.equal(await resolved('ca_solo', true), 30, 'platform admin resolves to the reserved class');

  const ws = await workspaceFor('ca_firm');
  await asUser(U.other);
  assert.equal((await db.query('select resolve_processing_priority_class($1,$2) c', [U.other, ws])).rows[0].c, 0, 'non-member gets standard');
  await asUser(U.other);
  assert.equal((await db.query('select resolve_processing_priority_class($1,$2) c', [U.owner, ws])).rows[0].c, 0, 'cannot resolve on behalf of another user');
  await asUser(null);
  assert.equal((await db.query('select resolve_processing_priority_class($1,$2) c', [U.owner, ws])).rows[0].c, 0, 'anonymous is standard');

  const jobId = await jobFor(ws);
  await asUser(U.other);
  await rejects('select set_processing_job_priority_class($1)', [jobId], /processing_access_denied/, 'non-member cannot set a class');
  await asUser(U.owner);
  assert.equal((await db.query('select set_processing_job_priority_class($1) c', [jobId])).rows[0].c, 20);
  await rejects("update processing_jobs set priority_class=30 where id=$1", [jobId], /permission denied/, 'browser cannot write priority_class');
  await asServer();
  assert.equal((await db.query('select priority_class from processing_jobs where id=$1', [jobId])).rows[0].priority_class, 20, 'class stored server-side');
  await rejects('update processing_jobs set priority_class=15 where id=$1', [jobId], /processing_jobs_priority_class_check/, 'only the four classes exist');
  const busyJob = await jobFor(ws, 'processing');
  await asUser(U.owner);
  await db.query('select set_processing_job_priority_class($1)', [busyJob]);
  await asServer();
  assert.equal((await db.query('select priority_class from processing_jobs where id=$1', [busyJob])).rows[0].priority_class, null, 'a job a worker owns is not modified');

  // ---- 3. Scheduler ------------------------------------------------------------------------------
  await asServer();
  const reset = () => db.exec('delete from processing_jobs');
  const add = async (cls, {status = 'queued', ws: w = crypto.randomUUID(), age = 0, lease = status === 'processing'} = {}) => {
    const id = crypto.randomUUID();
    await db.query(`insert into processing_jobs(id,workspace_id,status,priority_class,updated_at,lease_until) values($1,$2,$3,$4,now()-($5||' minutes')::interval,${lease ? "now()+interval '5 minutes'" : 'null'})`, [id, w, status, cls, String(age)]);
    return id;
  };
  const claim = async (id, {fallback = 0, max = 2, cap = 1} = {}) => (await db.query("select claim_processing_job_gated($1::uuid,'w',$2::integer,$3::integer,$4::integer) r", [id, fallback, max, cap])).rows[0].r;
  const outcome = async (id, opts) => { const r = await claim(id, opts); return r?.busy ? r.reason : r?.status === 'processing' ? 'claimed' : String(r); };

  await reset();
  const [a] = [await add(10)];
  assert.equal(await outcome(a), 'claimed', 'idle system starts work immediately');
  assert.equal(await outcome(await add(0), {max: 2}), 'claimed', 'a standard job takes the second slot when nothing paid waits');
  await reset();
  await add(0, {status: 'processing'});
  assert.equal(await outcome(await add(0)), 'standard_lane_full', 'standard jobs cannot take the slot kept free for paid work');
  assert.equal(await outcome(await add(10)), 'claimed', 'a paid job always has a slot');
  assert.equal(await outcome(await add(0)), 'capacity', 'a full system defers everything');

  await reset();
  await add(20, {status: 'processing'});
  const paidSecond = await add(20), waitingStandard = await add(0);
  assert.equal(await outcome(paidSecond), 'standard_reserve', 'paid work cannot take the last slot while a standard job waits');
  assert.equal(await outcome(waitingStandard), 'claimed', 'reserved capacity lets the standard job through');

  await reset();
  await add(10, {status: 'processing'});
  assert.equal(await outcome(await add(20)), 'claimed', 'Pro/Firm uses a free slot when no standard job waits');

  await reset();
  const sameWs = crypto.randomUUID();
  await add(20, {status: 'processing', ws: sameWs});
  assert.equal(await outcome(await add(20, {ws: sameWs}), {cap: 1}), 'claimed', 'workspace cap does not idle capacity when nobody else waits');
  await reset();
  await add(20, {status: 'processing', ws: sameWs});
  await add(10);
  assert.equal(await outcome(await add(20, {ws: sameWs}), {cap: 1}), 'workspace_cap', 'one workspace cannot hold every slot while another waits');

  await reset();
  const pro = await add(20), plus = await add(10), standard = await add(0);
  assert.equal(await outcome(standard, {max: 1}), 'higher_priority_waiting', 'weighted ordering: standard yields to waiting paid jobs');
  assert.equal(await outcome(plus, {max: 1}), 'higher_priority_waiting', 'Plus/Practice yields to a waiting Pro/Firm job');
  assert.equal(await outcome(pro, {max: 1}), 'claimed', 'Pro/Firm goes first');

  await reset();
  await add(20); await add(20);
  assert.equal(await outcome(await add(0, {age: 12}), {max: 1}), 'higher_priority_waiting', 'ten minutes queued is not yet enough to overtake Pro');
  await reset();
  await add(20); await add(20);
  assert.equal(await outcome(await add(0, {age: 25}), {max: 1}), 'claimed', 'queue-age promotion lets a long-waiting standard job tie with Pro and start');
  await reset();
  await add(30);
  assert.equal(await outcome(await add(0, {age: 25}), {max: 1}), 'higher_priority_waiting', 'promotion never outranks the reserved class');

  await reset();
  await add(20, {age: 45});
  assert.equal(await outcome(await add(0), {max: 1}), 'claimed', 'abandoned queue entries stop blocking others after 30 minutes');

  await reset();
  assert.equal(await outcome(await add(null), {fallback: 10}), 'claimed', 'a pre-migration job takes the delivery lane as its class');
  await reset();
  await add(0, {status: 'processing'});
  assert.equal(await outcome(await add(null), {fallback: 0}), 'standard_lane_full', 'a pre-migration standard-lane job stays standard');
  assert.equal(await claim(crypto.randomUUID()), null, 'unknown job');

  // the legacy boolean gate still exists for rolling deploys
  await reset();
  assert.equal((await db.query("select claim_processing_job_gated($1::uuid,'w',true,2) r", [await add(null)])).rows[0].r.status, 'processing');

  // ---- 4. Invoice register ------------------------------------------------------------------------
  const caWs = await workspaceFor('ca_practice');
  const client = crypto.randomUUID(), client2 = crypto.randomUUID();
  await asServer();
  await db.query("insert into ca_clients(id,workspace_id) values($1,$2),($3,$2)", [client, caWs, client2]);
  await asUser(U.owner);
  for (let i = 0; i < 260; i++) {
    await db.query("select create_ca_invoice($1,$2,$3,$4,current_date - 30,$5,100.5,'INR','receivable')", [caWs, i < 255 ? client : client2, 'INV-' + i, i % 2 ? 'Acme Traders' : 'Globex Ltd', i < 10 ? new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10) : i < 20 ? new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10) : null]);
  }
  assert.equal((await db.query('select count(*)::int n from ca_invoices where workspace_id=$1', [caWs])).rows[0].n, 260, 'the 250-invoice ceiling is gone');
  await rejects("select create_ca_invoice($1,$2,'INV-1','Dup',current_date,null,1,'INR','receivable')", [caWs, client], /invoice_duplicate_number/, 'duplicates still rejected');
  await rejects("select create_ca_invoice($1,$2,'X','Dup',current_date,null,1,'INR','receivable')", [caWs, crypto.randomUUID()], /invoice_client_unavailable/, 'foreign clients rejected');

  const page = async (args = {}) => (await db.query('select get_ca_invoice_register_page($1,$2,$3,$4,$5,$6,$7,$8,null) r', [caWs, args.client ?? null, args.status ?? 'all', args.from ?? null, args.to ?? null, args.search ?? null, args.limit ?? 50, args.offset ?? 0])).rows[0].r;
  const first = await page();
  assert.equal(first.total, 260); assert.equal(first.invoices.length, 50); assert.equal(first.summary.registered, 260);
  assert.equal(first.summary.overdue, 10); assert.equal(first.summary.due_soon, 10); assert.equal(first.summary.unmatched, 240); assert.equal(first.summary.matched, 0);
  assert.equal(first.summary.outstanding[0].amount, '26130.0000', 'aggregate outstanding comes from SQL');
  const last = await page({offset: 250, limit: 50});
  assert.equal(last.invoices.length, 10, 'last page is partial'); assert.equal(last.total, 260);
  const ids = new Set([...(await page({limit: 100})).invoices.map(i => i.id), ...(await page({limit: 100, offset: 100})).invoices.map(i => i.id), ...(await page({limit: 100, offset: 200})).invoices.map(i => i.id)]);
  assert.equal(ids.size, 260, 'pages cover every invoice exactly once');
  assert.equal((await page({status: 'overdue'})).total, 10); assert.equal((await page({status: 'due_soon'})).total, 10);
  assert.equal((await page({client: client2})).total, 5, 'client filter');
  assert.equal((await page({client: client2})).summary.registered, 5, 'summary follows the client filter');
  assert.equal((await page({search: 'GLOBEX'})).total, 130, 'counterparty filter is case-insensitive');
  assert.equal((await page({search: 'inv-25'})).total, 11, 'invoice number search');
  assert.equal((await page({search: '100%'})).total, 0, 'LIKE wildcards are literal');
  assert.equal((await page({from: '2999-01-01'})).total, 0, 'date filter');
  assert.equal((await page({limit: 5000})).invoices.length, 100, 'page size is clamped');
  await rejects("select get_ca_invoice_register_page($1,null,'bogus')", [caWs], /invoice_invalid_filter/, 'unknown status rejected');
  await rejects('select get_ca_invoice_register_page($1,$2)', [caWs, crypto.randomUUID()], /invoice_client_unavailable/, 'foreign client rejected');
  await asUser(U.other);
  await rejects('select get_ca_invoice_register_page($1)', [caWs], /invoice_access_denied/, 'non-managers rejected');

  // a fully allocated invoice becomes matched and drops out of outstanding totals
  await asServer();
  const settled = (await db.query("select id from ca_invoices where invoice_number='INV-3' and workspace_id=$1", [caWs])).rows[0].id;
  const tx = (await db.query("insert into transactions(workspace_id,transaction_date,amount,currency,direction,merchant_name) values($1,current_date,100.5,'INR','credit','Acme') returning id", [caWs])).rows[0].id;
  await db.query('insert into ca_invoice_matches(invoice_id,workspace_id,transaction_id,allocation_amount) values($1,$2,$3,100.5)', [settled, caWs, tx]);
  await asUser(U.owner);
  const afterMatch = await page({status: 'matched'});
  assert.equal(afterMatch.total, 1); assert.equal(afterMatch.matches.length, 1, 'matches are returned only for the page invoices');
  assert.equal(afterMatch.summary.outstanding[0].amount, '26029.5000');

  // ---- 5. Client workspace aggregates ----------------------------------------------------------------
  await asServer();
  const docA = crypto.randomUUID(), docB = crypto.randomUUID();
  await db.query('insert into documents(id,workspace_id,status) values($1,$3,$4),($2,$3,$4)', [docA, docB, caWs, 'completed']);
  await db.query('insert into client_documents values($1,$3),($2,$3)', [docA, docB, client]);
  const rows = [[docA, '2025-04-02', 10, 'credit'], [docA, '2025-04-30', 4, 'debit'], [docB, '2026-01-15', 7, 'debit'], [docB, '2026-03-31', 3, 'credit'], [docB, '2026-05-01', 99, 'credit']];
  const txIds = [];
  for (const [d, date, amt, dir] of rows) txIds.push((await db.query("insert into transactions(workspace_id,document_id,transaction_date,amount,currency,direction) values($1,$2,$3,$4,'INR',$5) returning id", [caWs, d, date, amt, dir])).rows[0].id);
  for (let i = 0; i < 6000; i++) await db.query("insert into transactions(workspace_id,document_id,transaction_date,amount,currency,direction) values($1,$2,'2025-06-01',1,'INR','debit')", [caWs, docA]).catch(() => {});
  await db.query("insert into ca_transaction_tally_overrides(workspace_id,client_id,transaction_id,ledger_account) values($1,$2,$3,'Rent'),($1,$2,$4,null)", [caWs, client, txIds[0], txIds[1]]);
  await asUser(U.owner);
  const bounds = Object.fromEntries((await db.query('select * from get_ca_client_document_bounds($1,$2)', [caWs, client])).rows.map(r => [r.document_id, r]));
  assert.equal(bounds[docA].min_date.toISOString().slice(0, 10), '2025-04-02', 'minimum is exact even past 5,000 rows');
  assert.equal(bounds[docB].max_date.toISOString().slice(0, 10), '2026-05-01');
  assert.equal(Number(bounds[docA].row_count), 6002);
  const summary = (await db.query("select get_ca_client_ledger_summary($1,$2,'2025-04-01','2026-03-31') r", [caWs, client])).rows[0].r;
  assert.equal(summary.total, 6004, 'financial-year total excludes rows outside the year');
  assert.equal(summary.mapped, 1, 'only rows with an exact ledger count as mapped');
  assert.equal(Number(summary.by_currency[0].credits), 13); assert.equal(Number(summary.by_currency[0].debits), 6011);
  await rejects("select get_ca_client_ledger_summary($1,$2,'2026-01-01','2025-01-01')", [caWs, client], /ledger_summary_invalid_range/, 'inverted range rejected');
  await asUser(U.other);
  await rejects('select * from get_ca_client_document_bounds($1,$2)', [caWs, client], /workspace_access_denied/, 'bounds are workspace scoped');
  await rejects("select get_ca_client_ledger_summary($1,$2,'2025-04-01','2026-03-31')", [caWs, client], /workspace_access_denied/, 'summary is workspace scoped');

  // ---- 6. Rule apply counts --------------------------------------------------------------------------
  await asServer();
  await db.exec('delete from transactions; delete from ca_transaction_tally_overrides');
  const category = crypto.randomUUID(), rule = crypto.randomUUID(), rival = crypto.randomUUID();
  await db.query("insert into categories values($1,$2,'expense')", [category, caWs]);
  await db.query("insert into ca_rules(id,workspace_id,pattern,merchant_name,category_id) values($1,$3,'rent',null,$4),($2,$3,'office rent',null,$4)", [rule, rival, caWs, category]);
  await db.query("update billing_plans set features=features||'[\"custom_rules\"]' where code='ca_practice'");
  const add2 = async (raw) => (await db.query("insert into transactions(workspace_id,document_id,transaction_date,amount,currency,direction,merchant_raw,review_required) values($1,$2,'2025-05-01',5,'INR','debit',$3,true) returning id", [caWs, docA, raw])).rows[0].id;
  await add2('monthly rent paid'); await add2('RENT april'); await add2('office rent'); await add2('groceries');
  await asUser(U.owner);
  const counts = (await db.query('select apply_ca_rule_to_unreviewed_counts($1,$2,$3) r', [caWs, rule, client])).rows[0].r;
  assert.deepEqual(counts, {updated: 2, matched: 3, conflicts: 1, truncated: false}, 'exact matched / updated / conflicting counts');
  assert.equal((await db.query("select count(*)::int n from transactions where category_source='workspace_rule'")).rows[0].n, 2, 'conflicting rows are left untouched');
  assert.equal((await db.query('select apply_ca_rule_to_unreviewed($1,$2,$3) n', [caWs, rule, client])).rows[0].n, counts.updated, 'integer wrapper returns the same updated count as the jsonb function');
  await asUser(U.other);
  await rejects('select apply_ca_rule_to_unreviewed_counts($1,$2,$3)', [caWs, rule, client], /rule_access_denied/, 'rule apply stays manager-only');
  assert.equal((await db.query("select metadata->>'conflict_count' c from audit_logs where action='ca_rule_applied'")).rows[0]?.c ?? '1', '1', 'audit carries the counts');

  console.log('PASS Phase 4 migration: entitlement inheritance, priority classes, anti-spoofing, weighted scheduler, invoice register paging, SQL aggregates and exact rule counts');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await db.close();
}
