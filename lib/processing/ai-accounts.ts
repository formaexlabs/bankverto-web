import 'server-only';
import {createServiceAdmin} from '../supabase/service-admin';
import {PROCESSING_CONFIG} from './config';
import {envForSlot, estimateNeurons, selectAccountSlot, type AccountSlot} from './neuron-budget.mjs';
import {setProviderUsageSink} from './workers-ai.mjs';

/**
 * Two Cloudflare Workers AI accounts, each with its own 10,000 Neuron daily allowance.
 * 'vision'   -> BANKVERTO_VISION_CLOUDFLARE_*      page and structured-file extraction
 * 'semantic' -> BANKVERTO_DESCRIPTION_CLOUDFLARE_* descriptions, categories, subscriptions
 * Either account may serve the other once it passes the failover threshold (File 1, 5.1).
 */
export class DailyAiQuotaPaused extends Error {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) { super('daily_ai_quota_paused'); this.retryAfterSeconds = retryAfterSeconds; }
}

const SYMMETRIC_FAILOVER = {vision: ['semantic'], semantic: ['vision']} as const;

async function readUsage(): Promise<Partial<Record<AccountSlot, number>>> {
  // Metering is advisory: if the table is not migrated yet or the read fails, assume headroom
  // rather than blocking paid work. Cloudflare itself still enforces the real cap.
  try {
    const admin = createServiceAdmin(AbortSignal.timeout(4000));
    const [vision, semantic] = await Promise.all([
      admin.rpc('get_provider_neurons', {p_slot: 'vision'}),
      admin.rpc('get_provider_neurons', {p_slot: 'semantic'}),
    ]);
    return {vision: vision.error ? 0 : Number(vision.data ?? 0), semantic: semantic.error ? 0 : Number(semantic.data ?? 0)};
  } catch { return {}; }
}

function slotConfigured(env: NodeJS.ProcessEnv, slot: AccountSlot) {
  const prefix = slot === 'vision' ? 'BANKVERTO_VISION_CLOUDFLARE_' : 'BANKVERTO_DESCRIPTION_CLOUDFLARE_';
  return Boolean(env[prefix + 'ACCOUNT_ID']?.trim() && env[prefix + 'API_TOKEN']?.trim());
}

/** Pick the account for the next call and return an env shaped for createStatement*(env). */
export async function accountEnv(preferred: AccountSlot, env: NodeJS.ProcessEnv = process.env) {
  const usage = await readUsage();
  const allowedFailover = {
    vision: SYMMETRIC_FAILOVER.vision.filter(slot => slotConfigured(env, slot)),
    semantic: SYMMETRIC_FAILOVER.semantic.filter(slot => slotConfigured(env, slot)),
  };
  const choice = selectAccountSlot({
    preferred, usage, limit: PROCESSING_CONFIG.dailyNeuronLimitPerAccount,
    failoverThreshold: PROCESSING_CONFIG.failoverNeuronThreshold, allowedFailover,
  });
  if (choice.paused) throw new DailyAiQuotaPaused(choice.retryAfterSeconds);
  return {env: envForSlot(env, choice.slot) as NodeJS.ProcessEnv, slot: choice.slot, failedOver: choice.failedOver};
}

/** Record estimated Neurons per call against whichever account actually served it. */
let meterInstalled = false;
export function installNeuronMeter(env: NodeJS.ProcessEnv = process.env) {
  if (meterInstalled) return;
  meterInstalled = true;
  const slotByAccount = new Map<string, AccountSlot>();
  const visionId = env.BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID?.trim(), descriptionId = env.BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID?.trim();
  if (visionId) slotByAccount.set(visionId.toLowerCase(), 'vision');
  if (descriptionId) slotByAccount.set(descriptionId.toLowerCase(), 'semantic');
  setProviderUsageSink(async ({account, usage}: {account: string; usage: {inputTokens: number; outputTokens: number} | null}) => {
    const slot = slotByAccount.get(String(account).trim().toLowerCase());
    // A call with no usage payload still consumed something; count a minimal floor so the meter never stalls.
    const neurons = usage ? estimateNeurons(usage) : 1;
    if (!slot || neurons <= 0) return;
    await createServiceAdmin(AbortSignal.timeout(4000)).rpc('record_provider_neurons', {p_slot: slot, p_neurons: neurons});
  });
}

/**
 * Enrichment is optional and has its own provider-error handling, so a full quota here must not
 * throw: fall back to the default account and let Cloudflare's own 429 flow through that handling.
 */
export async function semanticEnv(env: NodeJS.ProcessEnv = process.env) {
  installNeuronMeter(env);
  try { return (await accountEnv('semantic', env)).env; } catch (error) {
    if (error instanceof DailyAiQuotaPaused) return env;
    throw error;
  }
}
