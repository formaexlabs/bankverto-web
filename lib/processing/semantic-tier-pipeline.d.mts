import type {PublicMerchantRegistryEntry, RegistryLookupRow} from './merchant-registry.mjs';

export type SemanticPipelineMode = 'grounded_ai' | 'short_circuit';

export type Stage8RefHint = {
  n: string;
  c: string;
  m: 'exact' | 'isin' | 'token';
  s: string;
};

export type Stage8Tier1Hint = {
  r?: string;
  c?: string;
  l?: string;
};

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
  ref?: Stage8RefHint[];
  t1?: Stage8Tier1Hint;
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
  mode: SemanticPipelineMode;
  rows_total: number;
  t1_hint_rows?: number;
  registry_hint_rows?: number;
  tier1_hits?: number;
  registry_hits?: number;
  llm_rows: number;
  guard_corrections?: number;
  registry_ms: number;
  registry_failed: boolean;
};

export function resolveSemanticPipelineMode(env?: Record<string, string | undefined>): SemanticPipelineMode;

export function classifyStage8WithRegistry<TResult extends {index: number} = Record<string, unknown> & {index: number}>(params: {
  rows: Stage8RowInput[];
  catalogue?: ReadonlyArray<{id: number; name: string; kind?: string}>;
  workspaceType?: 'personal' | 'ca';
  country?: string;
  mode?: SemanticPipelineMode;
  registryDb?: {rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>} | null;
  registryTimeoutMs?: number;
  tier1Classify?: (rows: Stage8RowInput[], workspaceType: 'personal' | 'ca') => Stage8Tier1Result[];
  llmClassify?: (rows: Stage8RowInput[]) => Promise<TResult[]>;
  lookupBatch?: (
    db: {rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>} | null | undefined,
    rows: RegistryLookupRow[],
    options?: {country?: string},
  ) => Promise<Map<number, PublicMerchantRegistryEntry>>;
  lookupHints?: (
    db: {rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>} | null | undefined,
    rows: RegistryLookupRow[],
    options?: {country?: string; limit?: number},
  ) => Promise<{hints: Map<number, PublicMerchantRegistryEntry[]>; failed: boolean}>;
  diagnostic?: (event: Stage8Diagnostic) => void;
}): Promise<TResult[]>;
