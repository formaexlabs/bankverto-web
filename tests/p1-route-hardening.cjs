const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

const CLIENT_ID = '00000000-0000-4000-8000-000000000001';
const WORKSPACE_ID = '00000000-0000-4000-8000-000000000002';
const USER_ID = '00000000-0000-4000-8000-000000000003';
const DOC_ID = '00000000-0000-4000-8000-000000000004';

const NextResponse = {
  json: (body, init = {}) => ({ body, status: init.status || 200, headers: init.headers || {} }),
};

function compile(file, overrides) {
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const orig = mod.require.bind(mod);
  mod.require = (name) => (Object.prototype.hasOwnProperty.call(overrides, name) ? overrides[name] : orig(name));
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  mod._compile(out, file);
  return mod.exports;
}

function makeChain(result) {
  const q = {
    select: () => q,
    eq: () => q,
    in: () => q,
    order: () => q,
    maybeSingle: async () => result,
    range: async () => result,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return q;
}

function makeSuspenseSupabase({ featureResult, totalRows }) {
  return {
    rpc: async (name) => {
      if (name === 'has_plan_feature') return featureResult;
      throw new Error(`unexpected_rpc:${name}`);
    },
    from: (table) => {
      if (table === 'ca_clients') return makeChain({ data: { name: 'Acme LLP' }, error: null });
      if (table === 'ca_tally_profiles') return makeChain({ data: { suspense_ledger: 'Suspense A/c' }, error: null });
      if (table === 'client_documents') return makeChain({ data: [{ document_id: DOC_ID, documents: { id: DOC_ID, bank_account_id: null } }], error: null });
      if (table === 'ca_client_bank_accounts') return makeChain({ data: [], error: null });
      if (table === 'ca_transaction_tally_overrides') return makeChain({ data: [], error: null });
      if (table === 'transactions') {
        const q = {
          select: () => q,
          eq: () => q,
          in: () => q,
          order: () => q,
          range: async (from, to) => {
            if (from >= totalRows) return { data: [], error: null };
            const count = Math.min(to - from + 1, totalRows - from);
            const data = Array.from({ length: count }, (_, idx) => ({
              id: `tx-${from + idx}`,
              document_id: DOC_ID,
              transaction_date: '2026-01-01',
              merchant_raw: 'TEST',
              description: 'TEST',
              direction: 'debit',
              amount: '10.00',
            }));
            return { data, error: null };
          },
        };
        return q;
      }
      throw new Error(`unexpected_table:${table}`);
    },
  };
}

(async () => {
  const savedError = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args);

  try {
    const routes = [
      {
        name: 'split-voucher',
        file: 'app/api/ca/clients/[id]/split-voucher/route.ts',
        method: 'POST',
        extras: { '@/lib/decimal-format': { sumDecimals: (xs) => xs.join('+') } },
      },
      {
        name: 'contra-pair',
        file: 'app/api/ca/clients/[id]/contra-pair/route.ts',
        method: 'POST',
        extras: {
          '@/lib/ca-contra-pairing': { runContraAutoPairing: async () => ({ pairedCount: 0 }) },
          '@/lib/audit': { recordAudit: async () => {} },
        },
      },
      {
        name: 'suspense-roundtrip',
        file: 'app/api/ca/clients/[id]/suspense-roundtrip/route.ts',
        method: 'POST',
        extras: {
          '@/lib/exports/suspense-sheet': {
            buildSuspenseQueryWorkbook: async () => Buffer.from('ok'),
            matchSuspenseReplies: () => [],
          },
          '@/lib/decimal-format': { sumDecimals: (xs) => xs.join('+') },
          '@/lib/audit': { recordAudit: async () => {} },
        },
      },
    ];

    for (const r of routes) {
      let featureResult = { data: null, error: { code: '57014', message: 'statement timeout' } };
      const mod = compile(r.file, {
        'next/server': { NextResponse },
        '@/lib/workflow-context': {
          UUID: /^[0-9a-f-]{36}$/i,
          workflowContext: async () => ({
            ca: true,
            workspaceId: WORKSPACE_ID,
            user: { id: USER_ID },
            s: { rpc: async () => featureResult },
          }),
        },
        ...r.extras,
      });

      const res503 = await mod[r.method](new Request('https://example.test/api', { method: 'POST', body: '{}' }), {
        params: Promise.resolve({ id: CLIENT_ID }),
      });
      assert.equal(res503.status, 503, `${r.name} must return 503 on has_plan_feature error`);
      assert.equal(res503.body.code, 'feature_check_unavailable', `${r.name} must return feature_check_unavailable`);

      featureResult = { data: false, error: null };
      const res403 = await mod[r.method](new Request('https://example.test/api', { method: 'POST', body: '{}' }), {
        params: Promise.resolve({ id: CLIENT_ID }),
      });
      assert.equal(res403.status, 403, `${r.name} must return 403 when allowed=false and error=null`);
      assert.equal(res403.body.code, 'plan_required', `${r.name} must return plan_required`);
    }

    // Suspense round-trip GET: >10,000 rows returns 422 instead of silently truncating.
    const suspenseMod = compile('app/api/ca/clients/[id]/suspense-roundtrip/route.ts', {
      'next/server': { NextResponse },
      '@/lib/workflow-context': {
        UUID: /^[0-9a-f-]{36}$/i,
        workflowContext: async () => ({
          ca: true,
          workspaceId: WORKSPACE_ID,
          user: { id: USER_ID },
          s: makeSuspenseSupabase({ featureResult: { data: true, error: null }, totalRows: 10001 }),
        }),
      },
      '@/lib/exports/suspense-sheet': {
        buildSuspenseQueryWorkbook: async () => Buffer.from('ok'),
        matchSuspenseReplies: () => [],
      },
      '@/lib/decimal-format': { sumDecimals: (xs) => xs.join('+') },
      '@/lib/audit': { recordAudit: async () => {} },
    });

    const res422 = await suspenseMod.GET(new Request('https://example.test/api'), {
      params: Promise.resolve({ id: CLIENT_ID }),
    });
    assert.equal(res422.status, 422, 'suspense-roundtrip GET must return 422 when >10,000 transactions exist');
    assert.equal(res422.body.code, 'suspense_scan_limit_exceeded');
    assert.equal(res422.body.limit, 10000);
    assert.ok(logged.length >= 3, 'expected structured error logs for has_plan_feature failures');

    console.log('PASS p1-route-hardening: has_plan_feature 503 vs 403 and suspense-roundtrip 10,000-row cap');
  } finally {
    console.error = savedError;
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
