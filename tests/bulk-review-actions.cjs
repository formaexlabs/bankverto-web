const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const TX_1 = '22222222-2222-4222-8222-222222222222';
const TX_2 = '33333333-3333-4333-8333-333333333333';
const CAT_1 = '44444444-4444-4444-8444-444444444444';

function loadActions(supabase, revalidated) {
  const file = 'app/(app)/transactions/actions.ts';
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = module.paths;
  const orig = mod.require.bind(mod);
  mod.require = (name) => {
    if (name === 'next/cache') {
      return { revalidatePath: (p) => revalidated.push(p) };
    }
    if (name === '@/lib/audit') {
      return { recordAudit: async () => {} };
    }
    if (name === '@/lib/supabase/server') {
      return { createClient: async () => supabase };
    }
    if (name === '@/lib/transaction-filters') {
      return { filterRangeError: () => '' };
    }
    return orig(name);
  };
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  mod._compile(compiled, file);
  return mod.exports;
}

function makeSupabase({ rpcHandler, updateHandler, categoryHandler }) {
  return {
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-1' } } }),
    },
    rpc: rpcHandler,
    from: (table) => {
      if (table === 'categories') {
        return {
          select: () => ({
            eq: () => ({
              or: () => ({
                maybeSingle: categoryHandler || (async () => ({ data: { id: CAT_1, workspace_id: null }, error: null })),
              }),
            }),
          }),
        };
      }
      return {
        update: (payload) => ({
          eq: () => ({
            in: () => ({
              select: async () => updateHandler(payload),
            }),
          }),
        }),
      };
    },
  };
}

(async () => {
  // 1. Primary bulk RPC path clears reviews and revalidates /transactions and /dashboard
  {
    const revalidated = [];
    const calls = [];
    const actions = loadActions(
      makeSupabase({
        rpcHandler: async (fn, args) => {
          calls.push([fn, args]);
          if (fn === 'ensure_personal_workspace') return { data: WORKSPACE_ID, error: null };
          if (fn === 'bulk_mark_transactions_reviewed') {
            return { data: { updated_count: 2, failed_count: 0, locked_count: 0 }, error: null };
          }
          throw new Error('unexpected rpc ' + fn);
        },
        updateHandler: async () => {
          throw new Error('direct update should not run when bulk RPC succeeds');
        },
      }),
      revalidated
    );
    const res = await actions.bulkMarkReviewedAction({ scope: 'selected', ids: [TX_1, TX_2] });
    assert.equal(res.ok, true);
    assert.equal(res.updatedCount, 2);
    assert.equal(res.failedCount, 0);
    assert.deepEqual(revalidated, ['/transactions', '/dashboard']);
    assert(calls.some(([fn, args]) => fn === 'bulk_mark_transactions_reviewed' && args.p_workspace_id === WORKSPACE_ID && args.p_transaction_ids.length === 2));
  }

  // 2. Fallback to direct .update() when bulk RPC is missing clears all 3 flags
  {
    const revalidated = [];
    let updatePayload = null;
    const actions = loadActions(
      makeSupabase({
        rpcHandler: async (fn) => {
          if (fn === 'ensure_personal_workspace') return { data: WORKSPACE_ID, error: null };
          if (fn === 'bulk_mark_transactions_reviewed') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
          throw new Error('unexpected rpc ' + fn);
        },
        updateHandler: async (payload) => {
          updatePayload = payload;
          return { data: [{ id: TX_1 }, { id: TX_2 }], error: null };
        },
      }),
      revalidated
    );
    const res = await actions.bulkMarkReviewedAction({ scope: 'selected', ids: [TX_1, TX_2] });
    assert.equal(res.ok, true);
    assert.equal(res.updatedCount, 2);
    assert.deepEqual(updatePayload, {
      review_required: false,
      category_review_required: false,
      merchant_name_incomplete: false,
    });
    assert.deepEqual(revalidated, ['/transactions', '/dashboard']);
  }

  // 3. Per-row fallback MUST NOT count rows where review_required stays true
  {
    const revalidated = [];
    const actions = loadActions(
      makeSupabase({
        rpcHandler: async (fn) => {
          if (fn === 'ensure_personal_workspace') return { data: WORKSPACE_ID, error: null };
          if (fn === 'bulk_mark_transactions_reviewed') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
          if (fn === 'update_transaction_review') {
            return { data: { review_required: true }, error: null };
          }
          throw new Error('unexpected rpc ' + fn);
        },
        updateHandler: async () => ({ data: null, error: { code: '42501', message: 'permission denied for table transactions' } }),
      }),
      revalidated
    );
    const res = await actions.bulkMarkReviewedAction({ scope: 'selected', ids: [TX_1, TX_2] });
    assert.equal(res.ok, false);
    assert.equal(res.updatedCount, 0);
    assert.equal(res.failedCount, 2);
    assert.match(res.message, /category review/i);
    assert.deepEqual(revalidated, ['/transactions', '/dashboard']);
  }

  // 4. Accurate partial-failure reporting in per-row fallback
  {
    const revalidated = [];
    const actions = loadActions(
      makeSupabase({
        rpcHandler: async (fn, args) => {
          if (fn === 'ensure_personal_workspace') return { data: WORKSPACE_ID, error: null };
          if (fn === 'bulk_mark_transactions_reviewed') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
          if (fn === 'update_transaction_review') {
            return { data: { review_required: args.p_transaction_id === TX_2 }, error: null };
          }
          throw new Error('unexpected rpc ' + fn);
        },
        updateHandler: async () => ({ data: null, error: { code: '42501', message: 'permission denied for table transactions' } }),
      }),
      revalidated
    );
    const res = await actions.bulkMarkReviewedAction({ scope: 'selected', ids: [TX_1, TX_2] });
    assert.equal(res.ok, false);
    assert.equal(res.updatedCount, 1);
    assert.equal(res.failedCount, 1);
    assert.match(res.message, /1 transaction marked reviewed\. 1 remain under review/i);
    assert.deepEqual(revalidated, ['/transactions', '/dashboard']);
  }

  // 5. bulkApplyCategoryAction uses bulk RPC and revalidates /dashboard
  {
    const revalidated = [];
    const actions = loadActions(
      makeSupabase({
        rpcHandler: async (fn) => {
          if (fn === 'ensure_personal_workspace') return { data: WORKSPACE_ID, error: null };
          if (fn === 'bulk_apply_transaction_category') {
            return { data: { updated_count: 2, failed_count: 0, locked_count: 0 }, error: null };
          }
          throw new Error('unexpected rpc ' + fn);
        },
        updateHandler: async () => {
          throw new Error('direct update should not run when bulk RPC succeeds');
        },
      }),
      revalidated
    );
    const res = await actions.bulkApplyCategoryAction({ scope: 'selected', ids: [TX_1, TX_2], categoryId: CAT_1 });
    assert.equal(res.ok, true);
    assert.equal(res.updatedCount, 2);
    assert.deepEqual(revalidated, ['/transactions', '/dashboard']);
  }

  // 6. Draft migration clears all three review flags and enforces auth/grants
  const mig = fs.readFileSync('database/supabase/migrations/20261226123625_bulk_transaction_review_rpcs.sql', 'utf8');
  assert.match(mig, /CREATE OR REPLACE FUNCTION public\.bulk_mark_transactions_reviewed/i);
  assert.match(mig, /category_review_required = false/i);
  assert.match(mig, /merchant_name_incomplete = false/i);
  assert.match(mig, /non_category_review_required = false/i);
  assert.match(mig, /review_required = false/i);
  assert.match(mig, /REVOKE ALL ON FUNCTION public\.bulk_mark_transactions_reviewed\(uuid, uuid\[\]\) FROM PUBLIC, anon/i);
  assert.match(mig, /CREATE OR REPLACE FUNCTION public\.bulk_apply_transaction_category/i);
  assert.match(mig, /REVOKE ALL ON FUNCTION public\.bulk_apply_transaction_category\(uuid, uuid\[\], uuid\) FROM PUBLIC, anon/i);

  console.log('PASS bulk review actions: RPC primary path, 3-flag direct fallback, trigger-blocked row honesty, partial failure, dashboard revalidation');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
