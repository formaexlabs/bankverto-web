const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

function compile(file, overrides = {}) {
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const original = mod.require.bind(mod);
  mod.require = (name) => overrides[name] || original(name);
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    file,
  );
  return mod.exports;
}

const nextServer = {
  NextResponse: {
    json: (body, init = {}) => ({
      body,
      status: init.status || 200,
      headers: init.headers || {},
    }),
  },
};

const DOC_ID = '11111111-1111-4111-8111-111111111111';
const WS_ID = '22222222-2222-4222-8222-222222222222';
const JOB_ID = '33333333-3333-4333-8333-333333333333';
const HASH = 'a'.repeat(64);
const REQ_ID = '44444444-4444-4444-8444-444444444444';

function makeDb({ user = { id: 'u-1' }, doc = null, docError = null, job = null, telemetryError = false } = {}) {
  const calls = [];
  return {
    calls,
    auth: { getUser: async () => ({ data: { user } }) },
    from(table) {
      let columns = '';
      const q = { table, filters: [] };
      calls.push(q);
      const b = {
        select(cols) {
          columns = cols;
          q.columns = cols;
          return b;
        },
        eq(k, v) {
          q.filters.push([k, v]);
          return b;
        },
        order() {
          return b;
        },
        limit() {
          return b;
        },
        maybeSingle: async () => {
          if (table === 'documents') return { data: doc, error: docError };
          if (table === 'processing_jobs') {
            if (telemetryError && columns.includes('completed_pages')) {
              return { data: null, error: { message: 'column does not exist' } };
            }
            return { data: job, error: null };
          }
          return { data: null, error: null };
        },
      };
      return b;
    },
  };
}

const idempotency = compile('lib/upload-idempotency.ts');

(async () => {
  // 1. Unauthenticated -> 401
  {
    const route = compile('app/api/upload/status/route.ts', {
      'next/server': nextServer,
      '@/lib/supabase/server': { createClient: async () => makeDb({ user: null }) },
      '@/lib/upload-idempotency': idempotency,
    });
    const res = await route.GET(new Request(`https://example.test/api/upload/status?mode=job&documentId=${DOC_ID}`));
    assert.equal(res.status, 401);
  }

  // 2. Invalid UUID -> 400
  {
    const db = makeDb();
    const route = compile('app/api/upload/status/route.ts', {
      'next/server': nextServer,
      '@/lib/supabase/server': { createClient: async () => db },
      '@/lib/upload-idempotency': idempotency,
    });
    const res = await route.GET(new Request('https://example.test/api/upload/status?mode=job&documentId=not-a-uuid'));
    assert.equal(res.status, 400);
    assert.equal(db.calls.length, 0);
  }

  // 3. Missing / unauthorized document -> 404
  {
    const route = compile('app/api/upload/status/route.ts', {
      'next/server': nextServer,
      '@/lib/supabase/server': { createClient: async () => makeDb({ doc: null }) },
      '@/lib/upload-idempotency': idempotency,
    });
    const res = await route.GET(new Request(`https://example.test/api/upload/status?mode=job&documentId=${DOC_ID}`));
    assert.equal(res.status, 404);
  }

  // 4. Active job payload + private no-store header
  {
    const activeJob = {
      id: JOB_ID,
      status: 'processing',
      stage: 'cloudflare_vision',
      progress: 45,
      attempts: 1,
      continuations: 0,
      started_at: '2026-12-29T00:00:00Z',
      updated_at: '2026-12-29T00:00:10Z',
      error_code: null,
      error_message: null,
      completed_pages: 2,
      total_pages: 5,
      current_page: 3,
      lease_until: '2026-12-29T00:05:00Z',
    };
    const route = compile('app/api/upload/status/route.ts', {
      'next/server': nextServer,
      '@/lib/supabase/server': { createClient: async () => makeDb({ doc: { id: DOC_ID, status: 'processing' }, job: activeJob }) },
      '@/lib/upload-idempotency': idempotency,
    });
    const res = await route.GET(new Request(`https://example.test/api/upload/status?mode=job&documentId=${DOC_ID}`));
    assert.equal(res.status, 200);
    assert.equal(res.headers['Cache-Control'], 'private, no-store, max-age=0');
    assert.equal(res.body.documentStatus, 'processing');
    assert.deepEqual(res.body.job, activeJob);
  }

  // 5. Fallback when telemetry columns are missing
  {
    const baseJob = {
      id: JOB_ID,
      status: 'completed',
      stage: 'completed',
      progress: 100,
      attempts: 1,
      continuations: 0,
      started_at: '2026-12-29T00:00:00Z',
      updated_at: '2026-12-29T00:00:20Z',
      error_code: null,
      error_message: null,
    };
    const route = compile('app/api/upload/status/route.ts', {
      'next/server': nextServer,
      '@/lib/supabase/server': {
        createClient: async () => makeDb({ doc: { id: DOC_ID, status: 'completed' }, job: baseJob, telemetryError: true }),
      },
      '@/lib/upload-idempotency': idempotency,
    });
    const res = await route.GET(new Request(`https://example.test/api/upload/status?mode=job&documentId=${DOC_ID}`));
    assert.equal(res.status, 200);
    assert.equal(res.body.documentStatus, 'completed');
    assert.equal(res.body.job.status, 'completed');
  }

  // 6. Existing uploadRequestId + sourceHash contract remains intact
  {
    const route = compile('app/api/upload/status/route.ts', {
      'next/server': nextServer,
      '@/lib/supabase/server': {
        createClient: async () => makeDb({ doc: { id: DOC_ID, status: 'processing' }, job: { id: JOB_ID, status: 'processing', stage: 'queued', attempts: 1, started_at: null } }),
      },
      '@/lib/upload-idempotency': idempotency,
    });
    const res = await route.GET(new Request(`https://example.test/api/upload/status?workspaceId=${WS_ID}&uploadRequestId=${REQ_ID}&sourceHash=${HASH}`));
    assert.equal(res.status, 200);
    assert.equal(res.body.jobId, JOB_ID);
    assert.ok(typeof res.body.state === 'string');
  }

  // 7. StatementProcessing source contract: polls JSON endpoint with 2s->5s->10s backoff & single refresh on terminal transition
  const component = fs.readFileSync('app/(app)/statements/[id]/StatementProcessing.tsx', 'utf8');
  assert.match(component, /\/api\/upload\/status\?mode=job&documentId=/);
  assert.match(component, /startVisiblePolling/);
  assert.match(component, /setPollIntervalMs\(5000\), 30_000/);
  assert.match(component, /setPollIntervalMs\(10000\), 120_000/);
  assert.match(component, /refreshedTransitionRef/);
  assert.match(component, /if \(!stillActive\)/);

  // 8. proxy.ts exempts GET/HEAD /api/upload/status and /api/legal/semantic-preference
  const proxy = fs.readFileSync('proxy.ts', 'utf8');
  assert.match(proxy, /path === "\/api\/upload\/status"/);
  assert.match(proxy, /path === "\/api\/legal\/semantic-preference"/);

  console.log('PASS upload job status polling, legacy contract, backoff, deduplicated refresh, and proxy exemptions');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
