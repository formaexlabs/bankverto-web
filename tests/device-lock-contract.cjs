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
  const sql = fs.readFileSync('database/supabase/migrations/20270102133718_device_sessions_table.sql', 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.user_device_sessions/i);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /REVOKE ALL ON TABLE public\.user_device_sessions FROM PUBLIC,\s*anon,\s*authenticated/i);
  assert.match(sql, /GRANT SELECT,\s*INSERT,\s*UPDATE,\s*DELETE ON TABLE public\.user_device_sessions TO service_role/i);
  assert.doesNotMatch(sql, /CREATE POLICY/i, 'server-only table must have no direct client policies');

  // 2. Verify lib/device-lock.ts uses server-only table as sole source of truth (no user_metadata dual-write)
  const deviceLockSrc = fs.readFileSync('lib/device-lock.ts', 'utf8');
  assert.match(deviceLockSrc, /user_device_sessions/, 'must persist in server-only user_device_sessions table');
  assert.doesNotMatch(deviceLockSrc, /updateUser\(/, 'temporary user_metadata dual-write must be removed');
  assert.doesNotMatch(deviceLockSrc, /user_metadata/, 'must not read or write user_metadata for device lock');

  // 2b. Verify proxy.ts reads public.user_device_sessions via getActiveDeviceToken (never user_metadata)
  const proxySrc = fs.readFileSync('proxy.ts', 'utf8');
  assert.match(proxySrc, /getActiveDeviceToken\(\s*user\.id\s*\)/, 'proxy.ts must read authoritative token via getActiveDeviceToken');
  assert.match(proxySrc, /timingSafeEqual\(/, 'proxy.ts must compare device tokens in constant time');
  assert.doesNotMatch(proxySrc, /user_metadata/, 'proxy.ts must never read or fall back to user_metadata');
  assert.doesNotMatch(proxySrc, /active_device_token/, 'proxy.ts must not reference raw active_device_token metadata field');

  // 3. Runtime rollout safety: missing row/table fail open; unexpected DB error throws (503 in route)
  const store = new Map();
  let dbError = null;
  let updateUserCalled = false;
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
      updateUser: async () => {
        updateUserCalled = true;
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

  // Activate device session persists token to server-only table and sets HttpOnly cookie without dual-write
  const res = makeRes();
  const token = await lockMod.activateSingleDeviceSession(fakeSupabase, res, userA);
  assert.equal(await lockMod.getActiveDeviceToken(userA), token);
  assert.equal(updateUserCalled, false, 'activateSingleDeviceSession must not dual-write user_metadata');
  assert.equal(res._cookies.get(lockMod.DEVICE_LOCK_COOKIE).value, token);
  assert.equal(res._cookies.get(lockMod.DEVICE_LOCK_COOKIE).options.httpOnly, true);

  // 4. Runtime proxy.ts device-lock behavior
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://synthetic.supabase.invalid';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'synthetic-publishable-key';

  let mockUser = null;
  let signOutCalled = 0;
  let warnLogs = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnLogs.push(args.join(' '));

  const makeNextResponse = (kind, extra = {}) => {
    const headers = new Map();
    const cookies = new Map();
    return {
      kind,
      ...extra,
      headers: {
        set: (k, v) => headers.set(k.toLowerCase(), v),
        get: (k) => headers.get(k.toLowerCase()),
      },
      cookies: {
        set: (k, v, o) => cookies.set(k, { value: v, options: o }),
        get: (k) => cookies.get(k),
      },
      _cookies: cookies,
    };
  };

  const proxyMod = compile('proxy.ts', {
    '@/lib/security-policy': { securityPolicy: () => "default-src 'self'", publicSecurityPolicy: () => "default-src 'self'" },
    '@supabase/ssr': {
      createServerClient: () => ({
        auth: {
          getUser: async () => ({ data: { user: mockUser } }),
          signOut: async () => {
            signOutCalled += 1;
            return { error: null };
          },
        },
        rpc: async () => ({ data: true, error: null }),
      }),
    },
    'next/server': {
      NextResponse: {
        next: () => makeNextResponse('next', { status: 200 }),
        redirect: (url) => makeNextResponse('redirect', { status: 307, location: url.toString() }),
        json: (body, init = {}) => makeNextResponse('json', { status: init.status || 200, body }),
        rewrite: (url) => makeNextResponse('rewrite', { status: 200, location: url.toString() }),
      },
    },
    '@/lib/supabase/cookie-options': { AUTH_COOKIE_OPTIONS: {} },
    '@/lib/supabase/service-fetch': { serviceFetch: fetch },
    '@/lib/machine-routes': { isMachineRoute: () => false },
    '@/lib/navigation': { isProtectedPage: () => true, safeReturnTo: () => '/dashboard' },
    '@/lib/device-lock': lockMod,
  });

  const makeReq = (pathname, cookieToken) => {
    const parsed = new URL(`https://bankverto.invalid${pathname}`);
    const cloneUrl = () => {
      const u = new URL(parsed.toString());
      return u;
    };
    const cookieMap = new Map();
    if (cookieToken) cookieMap.set(lockMod.DEVICE_LOCK_COOKIE, cookieToken);
    return {
      method: 'GET',
      url: parsed.toString(),
      nextUrl: Object.assign(parsed, { clone: cloneUrl }),
      headers: new Headers(),
      cookies: {
        getAll: () => Array.from(cookieMap.entries()).map(([name, value]) => ({ name, value })),
        get: (name) => (cookieMap.has(name) ? { name, value: cookieMap.get(name) } : undefined),
        set: (name, value) => cookieMap.set(name, value),
      },
    };
  };

  try {
    const userB = '22222222-2222-4222-8222-222222222222';
    const spoofedToken = 'spoofed-device-token-000000000000';
    const serverToken = 'server-device-token-111111111111';

    // 4a. Missing row (pre-migration / PGRST116) -> allows request without logout
    mockUser = { id: userB, user_metadata: { active_device_token: spoofedToken } };
    store.delete(userB);
    dbError = { code: 'PGRST116', message: 'no rows found' };
    signOutCalled = 0;
    const missingRowRes = await proxyMod.proxy(makeReq('/dashboard', null));
    assert.equal(missingRowRes.kind, 'next', 'missing row (PGRST116) must not trigger logout');
    assert.equal(signOutCalled, 0);
    dbError = null;

    // 4b. Matching server token -> allows request
    store.set(userB, serverToken);
    signOutCalled = 0;
    const matchRes = await proxyMod.proxy(makeReq('/dashboard', serverToken));
    assert.equal(matchRes.kind, 'next');
    assert.equal(signOutCalled, 0);

    // 4c. Missing/empty cookie when server row exists -> redirects to /login?error=session-replaced (pages) / 401 (/api/*)
    signOutCalled = 0;
    const missingCookiePageRes = await proxyMod.proxy(makeReq('/dashboard', null));
    assert.equal(missingCookiePageRes.kind, 'redirect', 'missing cookie must trigger logout when server token exists');
    assert.match(missingCookiePageRes.location, /\/login\?error=session-replaced$/);
    assert.equal(signOutCalled, 1);

    signOutCalled = 0;
    const missingCookieApiRes = await proxyMod.proxy(makeReq('/api/accounts', ''));
    assert.equal(missingCookieApiRes.kind, 'json', 'empty cookie must return 401 when server token exists');
    assert.equal(missingCookieApiRes.status, 401);
    assert.equal(missingCookieApiRes.body.code, 'session_replaced');
    assert.equal(signOutCalled, 1);

    // 4d. Mismatched server token -> redirects to /login?error=session-replaced
    signOutCalled = 0;
    const mismatchPageRes = await proxyMod.proxy(makeReq('/dashboard', 'stale-device-token-999999999999'));
    assert.equal(mismatchPageRes.kind, 'redirect');
    assert.match(mismatchPageRes.location, /\/login\?error=session-replaced$/);
    assert.equal(signOutCalled, 1);

    // 4d. Mismatched server token on API route -> 401 session_replaced
    signOutCalled = 0;
    const mismatchApiRes = await proxyMod.proxy(makeReq('/api/accounts', 'stale-device-token-999999999999'));
    assert.equal(mismatchApiRes.kind, 'json');
    assert.equal(mismatchApiRes.status, 401);
    assert.equal(mismatchApiRes.body.code, 'session_replaced');
    assert.equal(signOutCalled, 1);

    // 4e. Spoofed user_metadata.active_device_token matching cookie CANNOT bypass server-side mismatch
    mockUser = { id: userB, user_metadata: { active_device_token: spoofedToken } };
    signOutCalled = 0;
    const spoofBypassRes = await proxyMod.proxy(makeReq('/dashboard', spoofedToken));
    assert.equal(spoofBypassRes.kind, 'redirect', 'spoofed user_metadata must not bypass server-side mismatch');
    assert.match(spoofBypassRes.location, /\/login\?error=session-replaced$/);
    assert.equal(signOutCalled, 1);

    // 4f. Transient DB/network error -> fail open with structured non-PII warning log (no user_metadata fallback)
    warnLogs = [];
    dbError = { code: '08006', message: 'connection failure' };
    signOutCalled = 0;
    const transientErrRes = await proxyMod.proxy(makeReq('/dashboard', 'any-cookie-token-123456789012'));
    assert.equal(transientErrRes.kind, 'next', 'transient DB failure in proxy should fail open for availability');
    assert.equal(signOutCalled, 0);
    assert.equal(warnLogs.length, 1, 'transient DB failure must emit structured warning log');
    const parsedWarn = JSON.parse(warnLogs[0]);
    assert.equal(parsedWarn.event, 'device_lock_lookup_failed');
    assert.equal(parsedWarn.code, '08006');
    assert.equal(parsedWarn.action, 'fail_open');
    assert.equal(warnLogs[0].includes(userB), false, 'warning log must not contain PII/user id');
    assert.equal(warnLogs[0].includes(spoofedToken), false, 'warning log must not contain device tokens');
  } finally {
    console.warn = origWarn;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
  }

  console.log('PASS device lock server-only table migration, proxy.ts enforcement, spoof resistance, and dual-write removal contract');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
