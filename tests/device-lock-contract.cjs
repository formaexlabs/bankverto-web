const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

function compile(file, overrides = {}) {
  const mod = new Module(file, module);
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

(async () => {
  // 1. Verify migration SQL enforces RLS + no client grants/policies
  const sql = fs.readFileSync('database/supabase/migrations/20270102180500_device_sessions_table.sql', 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.user_device_sessions/i);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.user_device_sessions FROM PUBLIC,\s*anon,\s*authenticated/i);
  assert.match(sql, /GRANT SELECT,\s*INSERT,\s*UPDATE,\s*DELETE ON TABLE public\.user_device_sessions TO service_role/i);
  assert.doesNotMatch(sql, /CREATE POLICY/i, 'server-only table must have no direct client policies');

  // 2. Verify lib/device-lock.ts writes server-only table and temporarily dual-writes user_metadata for proxy.ts
  const deviceLockSrc = fs.readFileSync('lib/device-lock.ts', 'utf8');
  assert.match(deviceLockSrc, /user_device_sessions/, 'must persist in server-only user_device_sessions table');
  assert.match(deviceLockSrc, /updateUser\(\s*\{\s*data:\s*\{\s*active_device_token:\s*token\s*\}\s*\}\s*\)/, 'temporary dual-write keeps untouched proxy.ts in sync');

  // 3. Runtime rollout safety: missing row/table fail open; unexpected DB error throws (503 in route)
  const store = new Map();
  let dbError = null;
  let mirroredToken = null;
  const adminClient = {
    from: (table) => {
      assert.equal(table, 'user_device_sessions');
      return {
        select: () => ({
          eq: (_col, userId) => ({
            maybeSingle: async () => {
              if (dbError) return { data: null, error: dbError };
              const row = store.get(userId);
              return { data: row ? { active_device_token: row } : null, error: null };
            },
          }),
        }),
        upsert: async (row) => {
          if (dbError) return { error: dbError };
          store.set(row.user_id, row.active_device_token);
          return { error: null };
        },
      };
    },
  };

  const lockMod = compile('lib/device-lock.ts', {
    'server-only': {},
    '@/lib/supabase/service-admin': { createServiceAdmin: () => adminClient },
  });

  const makeRes = () => {
    const cookies = new Map();
    return {
      cookies: { set: (k, v, o) => cookies.set(k, { value: v, options: o }) },
      _cookies: cookies,
    };
  };

  const userA = '11111111-1111-4111-8111-111111111111';
  const fakeSupabase = {
    auth: {
      signOut: async () => ({ error: null }),
      getUser: async () => ({ data: { user: { id: userA } } }),
      updateUser: async ({ data }) => {
        mirroredToken = data?.active_device_token ?? null;
        return { error: null };
      },
    },
  };

  // Missing row on rollout -> null (no forced logout)
  assert.equal(await lockMod.getActiveDeviceToken(userA), null);

  // Missing table / row PostgREST & Postgres error codes -> null (fail open for rollout)
  for (const code of ['PGRST116', '42P01', 'PGRST205']) {
    dbError = { code, message: 'missing relation or row' };
    assert.equal(await lockMod.getActiveDeviceToken(userA), null, `expected null for ${code}`);
  }

  // Unexpected DB error -> throws (must NOT silently bypass conflict check)
  dbError = { code: '08006', message: 'connection failure' };
  await assert.rejects(() => lockMod.getActiveDeviceToken(userA), (err) => err && err.code === '08006');
  dbError = null;

  // Activate device session persists token to server-only table, dual-writes metadata mirror, and sets HttpOnly cookie
  const res = makeRes();
  const token = await lockMod.activateSingleDeviceSession(fakeSupabase, res, userA);
  assert.equal(await lockMod.getActiveDeviceToken(userA), token);
  assert.equal(mirroredToken, token);
  assert.equal(res._cookies.get(lockMod.DEVICE_LOCK_COOKIE).value, token);
  assert.equal(res._cookies.get(lockMod.DEVICE_LOCK_COOKIE).options.httpOnly, true);

  console.log('PASS device lock server-only table migration, narrow fail-open, and proxy transition dual-write contract');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
