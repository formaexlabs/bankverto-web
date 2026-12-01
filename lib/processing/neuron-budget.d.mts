export const NEURON_RATES: Readonly<{inputPerToken: number; outputPerToken: number}>;
export function estimateNeurons(tokens?: {inputTokens?: number; outputTokens?: number}): number;
export function usageFromPayload(payload: unknown): {inputTokens: number; outputTokens: number} | null;
export function secondsUntilUtcReset(now?: Date): number;
export type AccountSlot = 'vision' | 'semantic';
export function selectAccountSlot(input: {preferred: AccountSlot; usage: Partial<Record<AccountSlot, number>>; limit: number; failoverThreshold: number; allowedFailover?: Record<AccountSlot, AccountSlot[]>; now?: Date}):
  {slot: AccountSlot; failedOver: boolean; paused: false} | {slot: null; failedOver: false; paused: true; code: 'daily_ai_quota_paused'; retryAfterSeconds: number; exhausted: boolean};
export function envForSlot(env: Record<string, string | undefined>, slot: AccountSlot): Record<string, string | undefined>;
