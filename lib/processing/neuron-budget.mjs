// Pure helpers for metering the two Cloudflare Workers AI accounts.
// Limits come from PROCESSING_CONFIG (config.ts) and are passed in, so this file has no I/O.

export const NEURON_RATES = Object.freeze({inputPerToken: 0.009091, outputPerToken: 0.027273});

/** Estimated Neurons for one call, rounded up so the meter never under-counts. */
export function estimateNeurons({inputTokens = 0, outputTokens = 0} = {}) {
  const input = Number(inputTokens), output = Number(outputTokens);
  if (!Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) return 0;
  return Math.ceil(input * NEURON_RATES.inputPerToken + output * NEURON_RATES.outputPerToken);
}

/** Read OpenAI-style usage from a Workers AI payload; null when the provider sent none. */
export function usageFromPayload(payload) {
  const usage = payload?.result?.usage ?? payload?.usage;
  const inputTokens = Number(usage?.prompt_tokens), outputTokens = Number(usage?.completion_tokens);
  if (!Number.isFinite(inputTokens) || !Number.isFinite(outputTokens)) return null;
  return {inputTokens, outputTokens};
}

/** Seconds until the next 00:00 UTC, when Cloudflare resets the free-tier allowance. */
export function secondsUntilUtcReset(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

/**
 * Choose which account slot may serve a call.
 * - Prefer the call's own slot while it is under `failoverThreshold`.
 * - Fail over only along `allowedFailover` (from -> to). Page images and raw rows must
 *   stay on the extraction ('vision') account unless the data-processing notice is
 *   extended, so by default only semantic -> vision is allowed.
 * - If nothing is usable return {paused:true} with the delay until the daily reset.
 */
export function selectAccountSlot({preferred, usage, limit, failoverThreshold, allowedFailover = {semantic: ['vision'], vision: []}, now = new Date()}) {
  if (!['vision', 'semantic'].includes(preferred)) throw new RangeError('unknown account slot');
  const used = slot => Number(usage?.[slot] ?? 0);
  if (used(preferred) < failoverThreshold) return {slot: preferred, failedOver: false, paused: false};
  for (const alternate of allowedFailover[preferred] ?? []) {
    if (used(alternate) < failoverThreshold) return {slot: alternate, failedOver: true, paused: false};
  }
  return {slot: null, failedOver: false, paused: true, code: 'daily_ai_quota_paused', retryAfterSeconds: secondsUntilUtcReset(now),
    exhausted: used(preferred) >= limit};
}

/** Credentials for a slot, as the env shape createStatementVision/createStatementWorkersAi read. */
export function envForSlot(env, slot) {
  const prefix = slot === 'vision' ? 'BANKVERTO_VISION_CLOUDFLARE_' : 'BANKVERTO_DESCRIPTION_CLOUDFLARE_';
  return {...env,
    BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID: env[prefix + 'ACCOUNT_ID'], BANKVERTO_VISION_CLOUDFLARE_API_TOKEN: env[prefix + 'API_TOKEN'],
    BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID: env[prefix + 'ACCOUNT_ID'], BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN: env[prefix + 'API_TOKEN']};
}
