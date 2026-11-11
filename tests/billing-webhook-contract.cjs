// Bounded signed webhook acceptance without Razorpay network or a database.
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

const body = compile('lib/request-body.ts');
const webhookMaxBytes = 1_000_000;
let verified = [];
let applied = [];
let notificationDrains=0;
let configured = true;
const route = compile('app/api/billing/webhook/route.ts', {
  'next/server': {
    NextResponse: {
      json: (data, init = {}) => ({ data, status: init.status || 200 }),
    },
  },
  '@/lib/transactional-mail': {scheduleTransactionalMail:()=>notificationDrains++},
  '@/lib/billing-bridge': {
    billingBridgeConfigured: () => configured,
    billingBridge: async value => {
      applied.push(value);
      return { ok: true };
    },
  },
  '@/lib/razorpay': {
    verifyRazorpayWebhook: (raw, signature) => {
      verified.push(raw);
      return signature === 'verified';
    },
  },
  '@/lib/request-validation': {
    isRecord: value => typeof value === 'object'
      && value !== null && !Array.isArray(value),
  },
  '@/lib/request-body': body,
});

function request(payload, opts = {}) {
  return new Request('https://bankverto.invalid/api/billing/webhook', {
    method: 'POST',
    headers: {
      'x-razorpay-signature': opts.signature || 'verified',
      'x-razorpay-event-id': opts.eventId || 'evt_synthetic',
      ...opts.headers,
    },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });
}

const valid = {
  event: 'subscription.charged',
  created_at: 1760000000,
  payload: {
    subscription: { entity: { id: 'sub_fixture', plan_id: 'plan_fixture', notes: { source: 'fixture' } } },
    payment: { entity: { id: 'pay_fixture', status: 'captured', amount: 100, currency: 'INR', email: 'fixture@example.test' } },
    refund: { entity: { id: 'rfnd_fixture', payment_id: 'pay_fixture', amount: 50, currency: 'INR' } },
  },
};
(async () => {
  const result = await route.POST(request(valid));
  assert.equal(result.status, 200);
  assert.equal(applied.length, 1);
  assert.deepEqual(applied[0], {
    action: 'apply_webhook',
    event_id: 'evt_synthetic',
    event_name: valid.event,
    event_created_at: valid.created_at,
    event_payload: {
      subscription: { entity: { id: 'sub_fixture', plan_id: 'plan_fixture' } },
      payment: { entity: { id: 'pay_fixture', status: 'captured', amount: 100, currency: 'INR' } },
      refund: valid.payload.refund,
    },
  });
  assert.deepEqual(verified[0], Buffer.from(JSON.stringify(valid)),
    'signature must cover unmodified raw body');

  for (const malformed of [
    null, [], 'a primitive', 42, false, {},
    { ...valid, payload: null },
    { ...valid, payload: [] },
    { ...valid, event: [] },
    { ...valid, event: '' },
    { ...valid, created_at: '1760000000' },
    { ...valid, created_at: -1 },
    { ...valid, created_at: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    const response = await route.POST(request(malformed));
    assert.equal(response.status, 400);
  }
  assert.equal(applied.length, 1, 'malformed events never mutate billing');

  const wrongSignature = await route.POST(request(valid, {
    signature: 'tampered',
  }));
  assert.equal(wrongSignature.status, 401);
  assert.equal(applied.length, 1);

  assert.equal((await route.POST(request('{'))).status, 400);
  assert.equal((await route.POST(request(valid, {
    headers: { 'content-length': String(webhookMaxBytes + 1) },
  }))).status, 413);

  // UTF-8 bytes, not characters, determine the security limit.
  const largeUnicode = JSON.stringify({
    ...valid, padding: 'é'.repeat(550_000),
  });
  assert.ok(largeUnicode.length < webhookMaxBytes);
  assert.ok(Buffer.byteLength(largeUnicode) > webhookMaxBytes);
  const before = verified.length;
  assert.equal((await route.POST(request(largeUnicode))).status, 413);
  assert.equal(verified.length, before,
    'oversized bodies must never reach signature verification');

  configured = false;
  assert.equal((await route.POST(request(valid))).status, 503);
  configured = true;

  assert.equal(applied.length, 1);
  assert.equal(notificationDrains,1,'Only a verified, successfully applied event schedules mail');
  console.log('PASS webhook byte limits, null/array handling, authentication and replay bridge');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
