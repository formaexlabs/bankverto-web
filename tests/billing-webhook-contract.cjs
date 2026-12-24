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
let notificationDrains=0;
let directConfigured = true;
const directMutations = [];
const reconciler = compile('lib/billing/webhook-reconciliation.ts', {
  'server-only': {},
  '../supabase/service-admin': {
    createServiceAdmin: () => ({
      from: table => {
        const values = {
          subscriptions: {plan_id:'product-1',metadata:{billing_price:{
            currency:'USD',provider_plan_id:'plan_usd',amount_minor:500,product_id:'product-1',
          }}},
          billing_plans: {id:'product-1',razorpay_plan_id:'plan_inr'},
        };
        const result = async()=>({data:table==='subscriptions'&&lookupId!=='sub_international'?null:values[table],error:null});
        let lookupId;
        const query = {select:()=>query,eq:(_key,value)=>{lookupId=value;return query;},abortSignal:()=>query,maybeSingle:result,single:result};
        return query;
      },
      rpc: (name,args) => ({abortSignal:async()=>{
        directMutations.push({name,args});
        return {data:{ok:true},error:null};
      }}),
    }),
  },
});
const released = [];
let releaseFails = false;
let drains = 0;
const route = compile('app/api/billing/webhook/route.ts', {
  'next/server': {
    NextResponse: {
      json: (data, init = {}) => ({ data, status: init.status || 200 }),
    },
  },
  '@/lib/transactional-mail': {scheduleTransactionalMail:()=>notificationDrains++},
  '@/lib/supabase/service-admin': {serviceAdminConfigured:()=>directConfigured},
  '@/lib/billing/webhook-reconciliation': reconciler,
  '@/lib/billing/superseded-subscriptions': {releaseSupersededSubscriptions:async id=>{released.push(id);if(releaseFails)throw new Error('cancel_failed');},scheduleProviderCancelDrain:()=>drains++},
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
  assert.equal(directMutations.length, 1);
  assert.deepEqual(directMutations[0], {name:'apply_billing_webhook',args:{
    p_event_id: 'evt_synthetic',
    p_event_name: valid.event,
    p_created_at: valid.created_at,
    p_payload: {
      subscription: { entity: { id: 'sub_fixture', plan_id: 'plan_fixture' } },
      payment: { entity: { id: 'pay_fixture', status: 'captured', amount: 100, currency: 'INR' } },
      refund: valid.payload.refund,
    },
  }});
  assert.deepEqual(verified[0], Buffer.from(JSON.stringify(valid)),
    'signature must cover unmodified raw body');

  // A failed provider cancellation returns 500; the redelivery (a database duplicate) drains it again.
  releaseFails = true;
  assert.equal((await route.POST(request(valid))).status, 500);
  releaseFails = false;
  assert.equal((await route.POST(request(valid))).status, 200);
  assert.deepEqual(released, ['sub_fixture','sub_fixture','sub_fixture']);
  assert.equal(drains, 3, 'every applied event schedules the cross-scope drain, even when the scoped release fails');
  directMutations.length = 1;
  notificationDrains = 1;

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
  assert.equal(directMutations.length, 1, 'malformed events never mutate billing');

  const wrongSignature = await route.POST(request(valid, {
    signature: 'tampered',
  }));
  assert.equal(wrongSignature.status, 401);
  assert.equal(directMutations.length, 1);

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

  assert.equal(directMutations.length, 1);
  assert.equal(notificationDrains,1,'Only a verified, successfully applied event schedules mail');
  directMutations.length=0;
  const international = {...valid,payload:{
    ...valid.payload,subscription:{entity:{id:'sub_international',plan_id:'plan_usd'}},
    payment:{entity:{id:'pay_fixture',status:'captured',amount:500,currency:'USD',email:'fixture@example.test'}},
  }};
  assert.equal((await route.POST(request(international,{signature:'invalid'}))).status,401);
  assert.equal(directMutations.length,0);
  directConfigured = false;
  assert.equal((await route.POST(request(international))).status,503);
  directConfigured = true;
  assert.equal((await route.POST(request(international))).status,200);
  const [{name,args}] = directMutations;
  assert.equal(name,'apply_billing_webhook');
  assert.equal(args.p_event_id,'evt_synthetic');
  assert.deepEqual(args.p_payload.subscription.entity,{
    id:'sub_international',plan_id:'plan_inr',bankverto_original_provider_plan_id:'plan_usd',
  });
  assert.deepEqual(args.p_payload.payment.entity,{id:'pay_fixture',status:'captured',amount:500,currency:'USD'});
  const wrongAmount = {...international,payload:{...international.payload,
    payment:{entity:{...international.payload.payment.entity,amount:499}}}};
  assert.equal((await route.POST(request(wrongAmount))).status,500);
  assert.equal(directMutations.length,1,'A currency mismatch never sends a second event to the database');
  console.log('PASS webhook byte limits, null/array handling, authentication and direct reconciliation');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
