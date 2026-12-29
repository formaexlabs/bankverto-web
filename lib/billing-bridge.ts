import 'server-only';
import {isDeepStrictEqual} from 'node:util';
import {currencyExponent, type BillingPrice, type CurrencyCatalog} from './currencies';
import {createServiceAdmin, serviceAdminConfigured} from './supabase/service-admin';

export type BillingBridgeAction =
  | 'catalog_status' | 'sync_plan' | 'activate_catalog' | 'currency_catalog' | 'resolve_price'
  | 'reserve_subscription' | 'set_subscription_provider' | 'change_subscription'
  | 'cancel_subscription' | 'cancel_pending_checkout' | 'supersede_checkout' | 'reserve_payg' | 'set_payg_order' | 'authorize_payment';

export type BillingBridgePayload = {
  action: BillingBridgeAction;
  currency?: string;
  actor_id?: string;
  plan_id?: string;
  workspace_id?: string;
  subscription_id?: string;
  payment_id?: string;
  pack_id?: string;
  provider_id?: string;
  idempotency_key?: string;
  immediate?: boolean;
  metadata?: Record<string, unknown>;
};

export class BillingBridgeError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'BillingBridgeError';
  }
}

const syncableCodes = [
  'personal_plus', 'personal_pro', 'personal_plus_annual', 'personal_pro_annual',
  'ca_solo', 'ca_practice', 'ca_firm', 'ca_solo_annual', 'ca_practice_annual', 'ca_firm_annual',
];
const canonicalPaygPackCodes = [
  'personal_pages_50', 'personal_pages_150', 'ca_pages_250', 'ca_pages_1000', 'ca_pages_2500',
];
const periods = ['monthly', 'yearly'];
const mutableStatus = ['active', 'authenticated', 'pending'];
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Database = ReturnType<typeof createServiceAdmin>;
type CatalogKind = 'plans' | 'packs';

function requiredId(value: string | undefined, field: string) {
  if (!value || !uuid.test(value)) throw new BillingBridgeError('Invalid ' + field, 400);
  return value;
}

function providerId(value: string | undefined, prefix: string) {
  if (!value || !new RegExp('^' + prefix + '_[A-Za-z0-9]{4,140}$').test(value)) {
    throw new BillingBridgeError('Invalid provider reference', 400);
  }
  return value;
}

function checked<T>(result: {data: T; error: unknown}) {
  if (result.error) throw new BillingBridgeError('Billing database is unavailable.', 503);
  return result.data;
}

function changed<T>(result: {data: T | null; error: {code?: string} | null}, message: string) {
  if (result.error?.code === '23505') throw new BillingBridgeError(message, 409);
  const row = checked<T | null>(result);
  if (!row) throw new BillingBridgeError(message, 409);
  return row;
}

function billingExponent(currency: string) {
  if (!/^[A-Z]{3}$/.test(currency)) throw new BillingBridgeError('Unsupported billing currency.', 400);
  try {return currencyExponent(currency);} catch {throw new BillingBridgeError('Unsupported billing currency.', 400);}
}

function readCurrencyCatalog(): CurrencyCatalog {
  const raw = process.env.BILLING_LOCAL_PRICES_JSON?.trim();
  const catalog: CurrencyCatalog = {plans: {}, packs: {}};
  if (!raw) return catalog;
  const invalid = () => new BillingBridgeError('Currency catalog is unavailable.', 503);
  if (raw.length > 100_000) throw invalid();
  let config: unknown;
  try {config = JSON.parse(raw);} catch {throw invalid();}
  const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  if (!record(config) || Object.keys(config).some(key => key !== 'plans' && key !== 'packs')) throw invalid();

  const providerIds = new Set<string>();
  for (const kind of ['plans', 'packs'] as const) {
    const products = config[kind] ?? {};
    if (!record(products)) throw invalid();
    for (const [code, currencies] of Object.entries(products)) {
      if (!/^[a-z0-9_]{1,80}$/.test(code) || Object.hasOwn(Object.prototype, code) || !record(currencies)) throw invalid();
      catalog[kind][code] = {};
      for (const [currency, price] of Object.entries(currencies)) {
        if (currency === 'INR' || !record(price)) throw invalid();
        if (price.active === false) continue;
        const amount = price.amount_minor;
        if (price.active !== true || typeof amount !== 'number' || !Number.isSafeInteger(amount) ||
            amount < 1 || amount > 2_147_483_647 || (billingExponent(currency) === 3 && amount % 10 !== 0)) throw invalid();
        const value: BillingPrice = {currency, amount_minor: amount};
        if (kind === 'plans') {
          const id = providerId(typeof price.provider_plan_id === 'string' ? price.provider_plan_id : undefined, 'plan');
          if (providerIds.has(id)) throw invalid();
          providerIds.add(id);
          value.provider_plan_id = id;
        }
        catalog[kind][code][currency] = value;
      }
    }
  }
  return catalog;
}

function publicCurrencyCatalog() {
  const catalog = readCurrencyCatalog();
  for (const prices of Object.values(catalog.plans)) {
    for (const price of Object.values(prices)) delete price.provider_plan_id;
  }
  return catalog;
}

function resolvePrice(product: {id: string; code: string; amount_inr_paise: number; razorpay_plan_id?: string | null}, currency: string, kind: CatalogKind) {
  billingExponent(currency);
  const inr: BillingPrice = {currency, amount_minor: product.amount_inr_paise};
  if (kind === 'plans' && product.razorpay_plan_id) inr.provider_plan_id = product.razorpay_plan_id;
  const price = currency === 'INR' ? inr : readCurrencyCatalog()[kind][product.code]?.[currency];
  if (!price || !Number.isSafeInteger(price.amount_minor) || price.amount_minor < 1 || (kind === 'plans' && !price.provider_plan_id)) {
    throw new BillingBridgeError('Currency price unavailable.', 409);
  }
  return {...price, product_code: product.code, product_id: product.id};
}

async function authorizeActor(db: Database, body: BillingBridgePayload) {
  const actor = requiredId(body.actor_id, 'actor');
  const profile = checked(await db.from('profiles').select('id,role').eq('id', actor).maybeSingle());
  if (!profile) throw new BillingBridgeError('Actor is not available', 403);
  return {actor, admin: profile.role === 'admin'};
}

async function ownedSubscription(db: Database, actor: string, id: string | undefined) {
  const subscription = checked(await db.from('subscriptions').select('id,workspace_id,plan_id,status,razorpay_subscription_id,metadata')
    .eq('id', requiredId(id, 'subscription')).eq('user_id', actor).maybeSingle());
  if (!subscription) throw new BillingBridgeError('Subscription not found', 404);
  return subscription;
}

async function ownedWorkspace(db: Database, actor: string, id: string | undefined, ownerOnly: boolean) {
  const workspaceId = requiredId(id, 'workspace');
  const workspace = checked(await db.from('workspaces').select('owner_id,workspace_type')
    .eq('id', workspaceId).maybeSingle());
  if (workspace?.workspace_type !== 'ca') throw new BillingBridgeError('CA workspace not found', 404);
  if (workspace.owner_id === actor) return workspaceId;
  if (!ownerOnly) {
    const member = checked(await db.from('workspace_members').select('role')
      .eq('workspace_id', workspaceId).eq('user_id', actor).maybeSingle());
    if (member && ['admin', 'owner'].includes(member.role)) return workspaceId;
  }
  throw new BillingBridgeError('Workspace billing access required', 403);
}

async function ownedPaygWorkspace(db: Database, actor: string, id: string | undefined) {
  const workspaceId = requiredId(id, 'workspace');
  const workspace = checked(await db.from('workspaces').select('owner_id,workspace_type')
    .eq('id', workspaceId).maybeSingle());
  if (!workspace || !['personal', 'ca'].includes(workspace.workspace_type)) {
    throw new BillingBridgeError('Workspace not found', 404);
  }
  if (workspace.owner_id === actor) {
    return {workspaceId, workspaceType: workspace.workspace_type as 'personal' | 'ca'};
  }
  if (workspace.workspace_type === 'ca') {
    const member = checked(await db.from('workspace_members').select('role')
      .eq('workspace_id', workspaceId).eq('user_id', actor).maybeSingle());
    if (member && ['admin', 'owner'].includes(member.role)) {
      return {workspaceId, workspaceType: 'ca' as const};
    }
  }
  throw new BillingBridgeError('Workspace billing access required', 403);
}

async function planFor(db: Database, id: string | undefined, activeOnly: boolean) {
  let query = db.from('billing_plans').select('id,code,family,billing_interval,amount_inr_paise,razorpay_plan_id,active')
    .eq('id', requiredId(id, 'plan'));
  if (activeOnly) query = query.eq('active', true);
  const plan = checked(await query.maybeSingle());
  if (!plan || !periods.includes(plan.billing_interval) || plan.amount_inr_paise <= 0) {
    throw new BillingBridgeError('Plan is not available', 409);
  }
  return plan;
}

async function reservePayg(db: Database, actor: string, body: BillingBridgePayload, currency: string) {
  const {workspaceId, workspaceType} = await ownedPaygWorkspace(db, actor, body.workspace_id);
  const key = body.idempotency_key ?? '';
  if (!/^[A-Za-z0-9._:-]{16,128}$/.test(key)) throw new BillingBridgeError('Invalid idempotency key', 400);
  const pack = checked(await db.from('payg_packs').select('id,code,pages,amount_inr_paise,workspace_type')
    .eq('id', requiredId(body.pack_id, 'pack')).eq('active', true).maybeSingle());
  if (!pack) throw new BillingBridgeError('PAYG pack not found', 404);
  if (pack.workspace_type && pack.workspace_type !== workspaceType) {
    throw new BillingBridgeError('PAYG pack does not match workspace type', 403);
  }
  let activeQuery = db.from('subscriptions').select('id,plan_id,billing_plans(code)').eq('status', 'active')
    .gt('current_period_end', new Date().toISOString()).limit(1);
  activeQuery = workspaceType === 'personal'
    ? activeQuery.eq('user_id', actor).is('workspace_id', null)
    : activeQuery.eq('workspace_id', workspaceId);
  const active = checked(await activeQuery.maybeSingle());
  const activePlan = active
    ? (Array.isArray(active.billing_plans) ? active.billing_plans[0] : active.billing_plans) as {code?: string} | null
    : null;
  if (!active || activePlan?.code === 'personal_free' || activePlan?.code === 'ca_free') {
    throw new BillingBridgeError(
      workspaceType === 'personal' ? 'Active paid Personal subscription required' : 'Active CA subscription required',
      403,
    );
  }

  const existing = async () => {
    const row = checked(await db.from('payment_transactions').select('id,amount_inr_paise,currency,razorpay_order_id,metadata')
      .eq('user_id', actor).eq('workspace_id', workspaceId).eq('kind', 'payg').eq('metadata->>idempotency_key', key).maybeSingle());
    if (!row) return null;
    if (row.metadata?.pack_code !== pack.code || row.currency !== currency) {
      throw new BillingBridgeError('Idempotency key belongs to another PAYG pack or currency', 409);
    }
    return {ok: true, payment_id: row.id, provider_id: row.razorpay_order_id, idempotent: true,
      billing_price: row.metadata?.billing_price ?? {currency: row.currency, amount_minor: row.amount_inr_paise}};
  };
  const previous = await existing();
  if (previous) return previous;
  const price = resolvePrice(pack, currency, 'packs');
  const result = await db.from('payment_transactions').insert({
    user_id: actor, workspace_id: workspaceId, kind: 'payg', status: 'created',
    currency: price.currency, amount_inr_paise: price.amount_minor,
    metadata: {pack_code: pack.code, pages: pack.pages, idempotency_key: key, billing_price: price},
  }).select('id').maybeSingle();
  if (result.error?.code === '23505') {
    const concurrent = await existing();
    if (concurrent) return concurrent;
  }
  const row = changed(result, 'PAYG checkout conflict');
  return {ok: true, payment_id: row.id, provider_id: null, idempotent: false, billing_price: price};
}

async function runBillingOperation(db: Database, body: BillingBridgePayload) {
  const {actor, admin} = await authorizeActor(db, body);
  const action = body.action;
  const currency = body.currency ?? 'INR';
  const metadata = body.metadata ?? {};

  switch (action) {
    case 'catalog_status': {
      if (!admin) throw new BillingBridgeError('Admin access required', 403);
      const [plans, packs] = await Promise.all([
        db.from('billing_plans').select('active,razorpay_plan_id').in('code', syncableCodes),
        db.from('payg_packs').select('code,active').in('code', canonicalPaygPackCodes),
      ]);
      const planRows = checked(plans) ?? [];
      const packRows = checked(packs) ?? [];
      return {
        plans: {total: syncableCodes.length, configured: planRows.filter(row => row.razorpay_plan_id).length, active: planRows.filter(row => row.active).length},
        payg: {total: canonicalPaygPackCodes.length, active: packRows.filter(row => row.active).length},
      };
    }
    case 'activate_catalog': {
      if (!admin) throw new BillingBridgeError('Admin access required', 403);
      const activation = checked(await db.rpc('activate_billing_catalog_after_provider_sync'));
      if (activation == null) throw new BillingBridgeError('Catalog activation failed', 503);
      return {ok: true, activation};
    }
    case 'sync_plan': {
      if (!admin) throw new BillingBridgeError('Admin access required', 403);
      const plan = await planFor(db, body.plan_id, false);
      const id = providerId(body.provider_id, 'plan');
      if (!syncableCodes.includes(plan.code)) throw new BillingBridgeError('Plan is not provider-syncable', 409);
      if (plan.razorpay_plan_id && plan.razorpay_plan_id !== id) throw new BillingBridgeError('Provider plan conflict', 409);
      if (!plan.razorpay_plan_id) {
        const result = await db.from('billing_plans').update({razorpay_plan_id: id}).eq('id', plan.id)
          .is('razorpay_plan_id', null).select('id').maybeSingle();
        if (!checked(result) && (await planFor(db, plan.id, false)).razorpay_plan_id !== id) {
          throw new BillingBridgeError('Provider plan synchronization race', 409);
        }
      }
      return {ok: true, plan_id: plan.id, provider_id: id};
    }
    case 'resolve_price':
      return resolvePrice(await planFor(db, body.plan_id, true), currency, 'plans');
    case 'reserve_subscription': {
      const plan = await planFor(db, body.plan_id, true);
      let workspaceId: string | null = null;
      if (plan.family === 'ca') workspaceId = await ownedWorkspace(db, actor, body.workspace_id, true);
      else if (body.workspace_id || plan.family !== 'personal') throw new BillingBridgeError('Invalid subscription scope', 400);
      const price = resolvePrice(plan, currency, 'plans');
      if (metadata.billing_price !== undefined && !isDeepStrictEqual(metadata.billing_price, price)) {
        throw new BillingBridgeError('Checkout price changed; refresh prices', 409);
      }
      const existingQuery = () => {
        let q = db
          .from('subscriptions')
          .select('id,plan_id,status,razorpay_subscription_id,metadata')
          .eq('user_id', actor)
          .eq('status', 'created')
          .order('created_at', { ascending: false })
          .limit(1);
        q = workspaceId ? q.eq('workspace_id', workspaceId) : q.is('workspace_id', null);
        return q.maybeSingle();
      };
      // Grants keep status 'active' after their term; close them so they release the one-paid-row index.
      if (!workspaceId) checked(await db.from('subscriptions').update({status: 'expired'})
        .eq('user_id', actor).is('workspace_id', null).eq('status', 'active').is('razorpay_subscription_id', null)
        .eq('metadata->>grant_type', 'admin_complimentary').lte('current_period_end', new Date().toISOString()));
      const result = await db.from('subscriptions').insert({
        user_id: actor, workspace_id: workspaceId, plan_id: plan.id, billing_interval: plan.billing_interval,
        status: 'created', metadata: {...metadata, billing_price: price},
      }).select('id').maybeSingle();
      if (result.error?.code === '23505') {
        const concurrent = checked(await existingQuery());
        if (concurrent && concurrent.plan_id === plan.id && concurrent.status === 'created') {
          if ((concurrent.metadata?.billing_price?.currency ?? 'INR') !== price.currency) {
            throw new BillingBridgeError('This saved checkout uses another currency', 409);
          }
          return {
            ok: true,
            subscription_id: concurrent.id,
            provider_id: concurrent.razorpay_subscription_id ?? null,
            idempotent: true,
          };
        }
      }
      return {
        ok: true,
        subscription_id: changed(result, 'Subscription checkout conflict').id,
        provider_id: null,
        idempotent: false,
      };
    }
    case 'set_subscription_provider': {
      const item = await ownedSubscription(db, actor, body.subscription_id);
      const patch: Record<string, unknown> = {};
      if (body.provider_id !== undefined) {
        const id = providerId(body.provider_id, 'sub');
        if (item.razorpay_subscription_id && item.razorpay_subscription_id !== id) {
          throw new BillingBridgeError('Subscription provider conflict', 409);
        }
        patch.razorpay_subscription_id = id;
      }
      if (body.metadata) {
        if (metadata.billing_price !== undefined && !isDeepStrictEqual(metadata.billing_price, item.metadata?.billing_price)) {
          throw new BillingBridgeError('Checkout price is immutable', 409);
        }
        patch.metadata = {...item.metadata, ...metadata};
      }
      if (!Object.keys(patch).length) throw new BillingBridgeError('No subscription reconciliation fields supplied', 400);
      let update = db.from('subscriptions').update(patch).eq('id', item.id).eq('user_id', actor);
      update = item.razorpay_subscription_id
        ? update.eq('razorpay_subscription_id', item.razorpay_subscription_id)
        : update.is('razorpay_subscription_id', null);
      if (body.metadata) update = item.metadata == null ? update.is('metadata', null) : update.eq('metadata', JSON.stringify(item.metadata));
      changed(await update.select('id').maybeSingle(), 'Subscription state changed');
      return {ok: true};
    }
    case 'change_subscription': {
      const item = await ownedSubscription(db, actor, body.subscription_id);
      if ((item.metadata?.billing_price?.currency ?? 'INR') !== 'INR' || !mutableStatus.includes(item.status)) {
        throw new BillingBridgeError('Subscription cannot be changed', 409);
      }
      const [target, current] = await Promise.all([
        planFor(db, body.plan_id, true),
        checkedPlanFamily(db, item.plan_id),
      ]);
      if (target.family !== current) throw new BillingBridgeError('Subscription plan family mismatch', 409);
      let preservedPaygPages = 0;
      if (item.workspace_id) {
        const paygRows = checked(await db
          .from('payg_credit_ledger')
          .select('remaining_pages,expires_at')
          .eq('workspace_id', item.workspace_id)
          .gt('pages_delta', 0)
          .gt('remaining_pages', 0)
          .gt('expires_at', new Date().toISOString())) ?? [];
        preservedPaygPages = Math.max(
          0,
          paygRows.reduce((sum: number, row: { remaining_pages?: number | null }) => sum + Number(row.remaining_pages ?? 0), 0),
        );
      }
      const patch = {
        metadata: {
          ...item.metadata,
          ...metadata,
          ...(item.workspace_id ? { preserved_payg_pages: preservedPaygPages } : {}),
        },
        ...(body.immediate ? {plan_id: target.id, billing_interval: target.billing_interval} : {}),
      };
      let update = db.from('subscriptions').update(patch).eq('id', item.id).eq('user_id', actor)
        .eq('plan_id', item.plan_id).eq('status', item.status);
      update = item.metadata == null ? update.is('metadata', null) : update.eq('metadata', JSON.stringify(item.metadata));
      changed(await update.select('id').maybeSingle(), 'Subscription state changed');
      return {ok: true, preserved_payg_pages: preservedPaygPages};
    }
    case 'cancel_subscription': {
      const item = await ownedSubscription(db, actor, body.subscription_id);
      const update = await db.from('subscriptions').update({cancel_at_period_end: true}).eq('id', item.id)
        .eq('user_id', actor).select('id').maybeSingle();
      changed(update, 'Subscription state changed');
      if (item.workspace_id) checked(await db.from('audit_logs').insert({
        workspace_id: item.workspace_id, actor_id: actor, action: 'subscription_cancel_at_period_end',
        entity_type: 'subscription', entity_id: item.id, metadata: {},
      }));
      return {ok: true, cancel_at_period_end: true};
    }
    case 'cancel_pending_checkout': {
      const item = await ownedSubscription(db, actor, body.subscription_id);
      // Guarded on 'created' so a webhook that activated the row in between wins.
      changed(await db.from('subscriptions').update({status: 'cancelled'}).eq('id', item.id)
        .eq('user_id', actor).eq('status', 'created').select('id').maybeSingle(), 'Subscription state changed');
      if (item.workspace_id) checked(await db.from('audit_logs').insert({
        workspace_id: item.workspace_id, actor_id: actor, action: 'subscription_checkout_cancelled',
        entity_type: 'subscription', entity_id: item.id, metadata: {},
      }));
      return {ok: true};
    }
    case 'supersede_checkout': {
      const item = await ownedSubscription(db, actor, body.subscription_id);
      // Guarded on unpaid statuses so a webhook that activated the row in between wins.
      changed(await db.from('subscriptions')
        .update({status: 'cancelled', metadata: {...item.metadata, ...metadata, superseded_by: 'new_checkout'}})
        .eq('id', item.id).eq('user_id', actor).in('status', ['created', 'authenticated', 'pending'])
        .select('id').maybeSingle(), 'Subscription state changed');
      if (item.workspace_id) checked(await db.from('audit_logs').insert({
        workspace_id: item.workspace_id, actor_id: actor, action: 'subscription_checkout_superseded',
        entity_type: 'subscription', entity_id: item.id, metadata: {},
      }));
      return {ok: true};
    }
    case 'reserve_payg':
      return reservePayg(db, actor, body, currency);
    case 'set_payg_order':
    case 'authorize_payment': {
      const settingOrder = action === 'set_payg_order';
      const id = providerId(body.provider_id, settingOrder ? 'order' : 'pay');
      const item = checked(await db.from('payment_transactions').select('id,kind,status,razorpay_order_id,razorpay_payment_id')
        .eq('id', requiredId(body.payment_id, 'payment')).eq('user_id', actor).maybeSingle());
      if (!item || item.kind !== 'payg') throw new BillingBridgeError('PAYG payment not found', 404);
      const providerColumn = settingOrder ? 'razorpay_order_id' : 'razorpay_payment_id';
      const currentId = item[providerColumn];
      if (currentId && currentId !== id) throw new BillingBridgeError('Payment provider conflict', 409);
      if (!settingOrder && item.status === 'captured') return {ok: true, captured: true};
      const patch = {[providerColumn]: id, ...(settingOrder ? {} : {status: 'authorized'})};
      let update = db.from('payment_transactions').update(patch).eq('id', item.id).eq('user_id', actor).eq('kind', 'payg');
      update = currentId ? update.eq(providerColumn, currentId) : update.is(providerColumn, null);
      if (!settingOrder) update = update.in('status', ['created', 'authorized']);
      changed(await update.select('id').maybeSingle(), 'Payment state changed');
      return {ok: true, ...(!settingOrder && {captured: false})};
    }
  }
  throw new BillingBridgeError('Unknown billing operation', 400);
}

async function checkedPlanFamily(db: Database, id: string) {
  return checked(await db.from('billing_plans').select('family').eq('id', id).single())?.family;
}

export function billingBridgeConfigured() {
  return serviceAdminConfigured();
}

export async function billingBridge<T = Record<string, unknown>>(payload: BillingBridgePayload): Promise<T> {
  if (payload.action === 'currency_catalog') return publicCurrencyCatalog() as T;
  if (!billingBridgeConfigured()) throw new BillingBridgeError('Billing database is not configured.', 503);
  return await runBillingOperation(createServiceAdmin(), payload) as T;
}
