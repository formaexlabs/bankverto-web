import type {PublicMerchantRegistryEntry, RegistryLookupRow} from './merchant-registry.mjs';

export type Stage8RowInput = {
  direction: 'credit' | 'debit';
  rawNarration: string;
  narration?: string;
  amount?: number | string | null;
  currency?: string | null;
  workspaceType?: 'personal' | 'ca';
  isolatedCounterparty?: string | null;
  paymentRail?: string | null;
  payment_rail?: string | null;
  [key: string]: unknown;
};

export type Stage8Tier1Result = {
  merchantName: string | null;
  transactionLabel: string;
  paymentRail: string;
  categoryName: string | null;
  categoryConfidence: number | null;
  categoryRationale: string | null;
};

export type Stage8Diagnostic = {
  stage: 'semantic_tier_pipeline';
  tier1_hits: number;
  registry_hits: number;
  llm_rows: number;
  registry_ms: number;
  registry_failed: boolean;
};

export function classifyStage8WithRegistry<TResult extends {index: number} = Record<string, unknown> & {index: number}>(params: {
  rows: Stage8RowInput[];
  catalogue?: ReadonlyArray<{id: number; name: string; kind?: string}>;
  workspaceType?: 'personal' | 'ca';
  country?: string;
  registryDb?: {rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>} | null;
  registryTimeoutMs?: number;
  tier1Classify?: (rows: Stage8RowInput[], workspaceType: 'personal' | 'ca') => Stage8Tier1Result[];
  llmClassify?: (rows: Stage8RowInput[]) => Promise<TResult[]>;
  lookupBatch?: (
    db: {rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>} | null | undefined,
    rows: RegistryLookupRow[],
    options?: {country?: string},
  ) => Promise<Map<number, PublicMerchantRegistryEntry>>;
  diagnostic?: (event: Stage8Diagnostic) => void;
}): Promise<TResult[]>;
