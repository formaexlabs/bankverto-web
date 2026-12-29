// Verify two-pass sync-plans conflict halting, forward migration PAYG pack
// scoping, and RBI >INR 15,000 renewal AFA disclosures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

function compile(path, overrides = {}) {
  const mod = new Module(path, module);
  mod.filename = path;
  mod.paths = module.paths;
  const requireOriginal = mod.require.bind(mod);
  mod.require = name => Object.hasOwn(overrides, name)
    ? overrides[name] : requireOriginal(name);
  const compiled = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  mod._compile(compiled.outputText, path);
  return mod.exports;
}

const SYNCABLE_CODES = [
  ['ca_solo', 'monthly', 79900, 1, null],
  ['ca_practice', 'monthly', 199900, 2, null],
  ['personal_plus', 'monthly', 19900, 2, 'plan_existing_pp_m'],
  ['ca_firm', 'monthly', 449900, 3, null],
  ['personal_pro', 'monthly', 39900, 3, null],
  ['ca_solo_annual', 'yearly', 799000, 4, null],
  ['personal_plus_annual', 'yearly', 199000, 4, 'plan_existing_pp_y'],
  ['ca_practice_annual', 'yearly', 1999000, 5, null],
  ['personal_pro_annual', 'yearly', 399000, 5, null],
  ['ca_firm_annual', 'yearly', 4499000, 6, null],
];

function makePlans() {
  return SYNCABLE_CODES.map(([code, billing_interval, amount_inr_paise, sort_order, razorpay_plan_id], idx) => ({
    id: `plan-row-${idx}`,
    code,
    name: code,
    description: code,
    billing_interval,
    amount_inr_paise,
    sort_order,
    razorpay_plan_id,
    active: Boolean(razorpay_plan_id),
  }));
}

async function runSyncScenario(findImpl, createImpl) {
  const created = [];
  const bridgeCalls = [];
  class FakeBillingBridgeError extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
    }
  }
  const route = compile('app/api/billing/sync-plans/route.ts', {
    'next/server': {
      NextResponse: {
        json: (data, init = {}) => ({ data, status: init.status || 200 }),
      },
    },
    '@/lib/billing-readiness': { liveBillingReadiness: () => ({ ready: true, missing: [] }) },
    '@/lib/processing-readiness': { processingReadiness: async () => ({ ready: true }) },
    '@/lib/billing-bridge': {
      billingBridgeConfigured: () => true,
      BillingBridgeError: FakeBillingBridgeError,
      billingBridge: async payload => {
        bridgeCalls.push(payload);
        if (payload.action === 'activate_catalog') {
          return { activation: { paid_plans_active: 10, payg_packs_active: 5 } };
        }
        return { ok: true };
      },
    },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: 'admin-1' } } }) },
        rpc: async name => (name === 'is_admin' ? { data: true, error: null } : { data: null, error: null }),
        from: () => {
          const query = {
            select: () => query,
            in: () => query,
            order: async () => ({ data: makePlans(), error: null }),
          };
          return query;
        },
      }),
    },
    '@/lib/razorpay': {
      razorpayReadinessStatus: async () => ({
        mode: 'live',
        apiConfigured: true,
        webhookConfigured: true,
        providerReachable: true,
      }),
      findRazorpayPlanByCode: findImpl,
      createRazorpayPlan: async input => {
        const code = input.notes?.bankverto_plan_code || input.code;
        created.push(code);
        if (createImpl) return createImpl(input);
        return { id: `plan_created_${created.length}` };
      },
    },
  });

  const res = await route.POST();
  return { res, created, bridgeCalls };
}

(async () => {
  // 1. Conflict on personal_plus halts BEFORE ca_solo (sort_order: 1) is created.
  {
    const { res, created, bridgeCalls } = await runSyncScenario(async spec => {
      if (spec.code === 'personal_plus') return { id: 'plan_mismatched_pp' };
      if (spec.code === 'personal_plus_annual') return { id: 'plan_existing_pp_y' };
      return null;
    });
    assert.equal(res.status, 409);
    assert.equal(res.data.planCode, 'personal_plus');
    assert.equal(res.data.reason, 'configured_plan_id_mismatch');
    assert.deepEqual(created, [], 'no new Razorpay plans may be created on personal_plus conflict');
    assert.deepEqual(bridgeCalls, [], 'no sync_plan or activate_catalog calls may run on conflict');
  }

  // 2. Conflict on personal_plus_annual halts BEFORE any missing plan is created.
  {
    const { res, created, bridgeCalls } = await runSyncScenario(async spec => {
      if (spec.code === 'personal_plus') return { id: 'plan_existing_pp_m' };
      if (spec.code === 'personal_plus_annual') throw new Error('razorpay_plan_conflict');
      return null;
    });
    assert.equal(res.status, 409);
    assert.equal(res.data.planCode, 'personal_plus_annual');
    assert.equal(res.data.reason, 'duplicate_exact_term_plan');
    assert.deepEqual(created, [], 'no new Razorpay plans may be created on personal_plus_annual conflict');
    assert.deepEqual(bridgeCalls, [], 'no sync_plan or activate_catalog calls may run on conflict');
  }

  // 3. Happy path validates 2 existing plans first, creates 8 missing, then activates.
  {
    const { res, created, bridgeCalls } = await runSyncScenario(async spec => {
      if (spec.code === 'personal_plus') return { id: 'plan_existing_pp_m' };
      if (spec.code === 'personal_plus_annual') return { id: 'plan_existing_pp_y' };
      return null;
    });
    assert.equal(res.status, 200);
    assert.equal(created.length, 8);
    assert.deepEqual(res.data.alreadyConfigured, ['personal_plus', 'personal_plus_annual']);
    assert.equal(bridgeCalls.filter(c => c.action === 'sync_plan').length, 8);
    assert.equal(bridgeCalls.at(-1).action, 'activate_catalog');
  }

  // 4. Superseded plan (ca_solo at 69900) is ignored via real findRazorpayPlanByCode;
  //    Pass 2 creates current ca_solo (79900), and retry recovers it without duplicate create.
  {
    const originalFetch = globalThis.fetch;
    const prevKeyId = process.env.RAZORPAY_KEY_ID;
    const prevSecret = process.env.RAZORPAY_KEY_SECRET;
    process.env.RAZORPAY_KEY_ID = 'rzp_test_sync_safety';
    process.env.RAZORPAY_KEY_SECRET = 'secret';
    try {
      const { findRazorpayPlanByCode } = compile('lib/razorpay.ts');
      const catalog = [
        { id: 'plan_existing_pp_m', period: 'monthly', interval: 1, item: { amount: 19900, currency: 'INR' }, notes: { bankverto_plan_code: 'personal_plus' } },
        { id: 'plan_existing_pp_y', period: 'yearly', interval: 1, item: { amount: 199000, currency: 'INR' }, notes: { bankverto_plan_code: 'personal_plus_annual' } },
        { id: 'plan_old_ca_solo_699', period: 'monthly', interval: 1, item: { amount: 69900, currency: 'INR' }, notes: { bankverto_plan_code: 'ca_solo' } },
      ];
      globalThis.fetch = async () => ({
        ok: true,
        text: async () => JSON.stringify({ items: catalog }),
      });

      // First run: ca_solo@69900 is ignored, so ca_solo@79900 is created.
      const firstRun = await runSyncScenario(findRazorpayPlanByCode, async input => {
        const plan = {
          id: `plan_new_${input.code}_${input.amountPaise}`,
          period: input.period,
          interval: 1,
          item: { amount: input.amountPaise, currency: 'INR' },
          notes: { bankverto_plan_code: input.code },
        };
        catalog.push(plan);
        return plan;
      });
      assert.equal(firstRun.res.status, 200);
      assert.ok(firstRun.created.includes('ca_solo'), 'ca_solo@79900 must be created when only 69900 exists');
      assert.equal(firstRun.created.length, 8);

      // Retry: ca_solo@79900 is recovered alongside ca_solo@69900 with zero duplicate creates.
      const retryRun = await runSyncScenario(findRazorpayPlanByCode);
      assert.equal(retryRun.res.status, 200);
      assert.deepEqual(retryRun.created, [], 'retry must recover all newly created plans without duplicates');
      assert.ok(retryRun.res.data.recovered.includes('ca_solo'));
      assert.equal(retryRun.res.data.recovered.length, 8);

      // Duplicate exact-term ca_solo@79900 still fails with 409 razorpay_plan_conflict.
      catalog.push({
        id: 'plan_dup_ca_solo_799',
        period: 'monthly',
        interval: 1,
        item: { amount: 79900, currency: 'INR' },
        notes: { bankverto_plan_code: 'ca_solo' },
      });
      const dupRun = await runSyncScenario(findRazorpayPlanByCode);
      assert.equal(dupRun.res.status, 409);
      assert.equal(dupRun.res.data.planCode, 'ca_solo');
      assert.equal(dupRun.res.data.reason, 'duplicate_exact_term_plan');
      assert.deepEqual(dupRun.created, [], 'duplicate exact-term plan must abort without creating');
    } finally {
      globalThis.fetch = originalFetch;
      if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
      else process.env.RAZORPAY_KEY_ID = prevKeyId;
      if (prevSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
      else process.env.RAZORPAY_KEY_SECRET = prevSecret;
    }
  }

  // 4. Forward migration restricts payg_packs updates strictly to the 5 canonical codes.
  const migrationPath = 'database/supabase/migrations/20261229050000_restrict_payg_activation_canonical_packs.sql';
  const sql = fs.readFileSync(migrationPath, 'utf8');
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.activate_billing_catalog_after_provider_sync\(\)/);
  assert.match(sql, /SECURITY DEFINER/);
  assert.match(sql, /SET search_path TO ''/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.activate_billing_catalog_after_provider_sync\(\) FROM PUBLIC, anon, authenticated;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.activate_billing_catalog_after_provider_sync\(\) TO service_role;/);
  for (const code of ['personal_pages_50', 'personal_pages_150', 'ca_pages_250', 'ca_pages_1000', 'ca_pages_2500']) {
    assert.match(sql, new RegExp(`'${code}'`), `migration must include canonical pack ${code}`);
  }
  assert.match(sql, /if v_payg_count <> 5 then\s+raise exception 'payg_pack_catalog_incomplete';/i);
  assert.match(
    sql,
    /update public\.payg_packs\s+set active = true\s+where code = any\(expected_payg_codes\)\s+and amount_inr_paise > 0\s+and pages > 0;/i,
  );
  assert.doesNotMatch(
    sql,
    /update public\.payg_packs\s+set active = true\s+where amount_inr_paise > 0 and pages > 0;/i,
    'unrestricted payg_packs activation must not remain',
  );

  // 5. RBI >INR 15,000 footnote includes UPI AutoPay and card AFA wording in both views.
  const pricingCheckout = fs.readFileSync('app/(public)/pricing/PricingCheckout.tsx', 'utf8');
  assert.match(pricingCheckout, /CA Practice at ₹19,990\/yr and CA Firm at ₹44,990\/yr/);
  assert.match(pricingCheckout, /not eligible for UPI AutoPay/);
  assert.match(pricingCheckout, /authentication \(AFA\) at renewal/);

  const caUpgrade = fs.readFileSync('app/(app)/ca/upgrade/UpgradeClient.tsx', 'utf8');
  assert.match(caUpgrade, /Annual plans above ₹15,000 are not eligible for UPI AutoPay/);
  assert.match(caUpgrade, /authentication \(AFA\) at renewal/);

  // 6. catalog_status counts only the 5 canonical PAYG pack codes so retired packs
  //    do not prevent admin-status from reporting activated: true.
  {
    const canonicalPayg = ['personal_pages_50', 'personal_pages_150', 'ca_pages_250', 'ca_pages_1000', 'ca_pages_2500'];
    const allPaygRows = [
      ...canonicalPayg.map(code => ({ code, active: true })),
      ...['pages_100', 'pages_500', 'pages_500_v3', 'pages_1000', 'pages_2000', 'pages_2000_v3', 'pages_3000', 'pages_5000', 'pages_5000_v3']
        .map(code => ({ code, active: false })),
    ];
    const allPlanRows = SYNCABLE_CODES.map(([code], idx) => ({
      code,
      active: true,
      razorpay_plan_id: `plan_live_${idx}`,
    }));
    const fakeDb = {
      from: table => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: '00000000-0000-4000-8000-000000000001', role: 'admin' }, error: null }),
              }),
            }),
          };
        }
        if (table === 'billing_plans') {
          return {
            select: () => ({
              in: async (_col, codes) => ({
                data: allPlanRows.filter(row => codes.includes(row.code)),
                error: null,
              }),
            }),
          };
        }
        if (table === 'payg_packs') {
          return {
            select: () => ({
              in: async (_col, codes) => ({
                data: allPaygRows.filter(row => codes.includes(row.code)),
                error: null,
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };
    const bridge = compile('lib/billing-bridge.ts', {
      'server-only': {},
      './currencies': { currencyExponent: () => 2 },
      './supabase/service-admin': {
        serviceAdminConfigured: () => true,
        createServiceAdmin: () => fakeDb,
      },
    });
    const catalog = await bridge.billingBridge({
      action: 'catalog_status',
      actor_id: '00000000-0000-4000-8000-000000000001',
    });
    assert.deepEqual(catalog, {
      plans: { total: 10, configured: 10, active: 10 },
      payg: { total: 5, active: 5 },
    });

    const statusRoute = compile('app/api/billing/admin-status/route.ts', {
      'next/server': { NextResponse: { json: (data, init = {}) => ({ data, status: init.status || 200 }) } },
      '@/lib/processing-readiness': { processingReadiness: async () => ({ ready: true }) },
      '@/lib/legal-business': {
        legalBusinessReadiness: () => ({ ready: true, missing: [] }),
        paidLaunchReadiness: () => ({ ready: true, missing: [] }),
      },
      '@/lib/billing-readiness': { liveBillingReadiness: () => ({ ready: true, missing: [] }) },
      '@/lib/supabase/server': {
        createClient: async () => ({
          auth: { getUser: async () => ({ data: { user: { id: '00000000-0000-4000-8000-000000000001' } } }) },
          rpc: async name => (name === 'is_admin' ? { data: true, error: null } : { data: null, error: null }),
        }),
      },
      '@/lib/billing-bridge': {
        billingBridgeConfigured: () => true,
        billingBridge: bridge.billingBridge,
      },
      '@/lib/razorpay': {
        razorpayReadinessStatus: async () => ({ mode: 'live', apiConfigured: true, webhookConfigured: true, providerReachable: true }),
        razorpayWebhookRequirements: () => ({ endpoint: 'https://bankverto.com/api/billing/webhook', events: [] }),
      },
    });
    const res = await statusRoute.GET();
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.payg, { total: 5, active: 5 });
    assert.equal(res.data.activated, true);
  }

  console.log('PASS billing sync safety: two-pass validation, canonical PAYG migration guard, catalog_status scoping, and RBI AFA footnotes');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
