export type PublicMerchantRegistryEntry = {
  alias_norm: string;
  display_name: string;
  match_mode: 'exact' | 'isin' | 'token';
  direction: 'dr' | 'cr' | 'both';
  country_code: string;
  region: string;
  personal_category: string;
  ca_category: string;
  mcc_code: string | null;
  source: string;
  confidence: number;
  location_count: number;
  raw_category: string | null;
  is_active?: boolean;
};

export type RegistryLookupRow = {
  description?: string | null;
  narration?: string | null;
  merchant_raw?: string | null;
  direction?: 'debit' | 'credit' | 'dr' | 'cr' | string | null;
  payment_rail?: string | null;
};

export function normalizeRegistryAlias(value: string | null | undefined): string;
export function normalizeTxDirection(direction: string | null | undefined): 'dr' | 'cr' | 'both';
export function shouldBypassRegistry(narration: string | null | undefined): boolean;
export function extractRegistryCandidates(row: RegistryLookupRow): {
  aliases: string[];
  isins: string[];
  bypassed: boolean;
};
export function directionMatches(entryDirection: string | null | undefined, txDirection: string | null | undefined): boolean;
export function isNseEquityAllowed(entry: PublicMerchantRegistryEntry | null | undefined, row: RegistryLookupRow): boolean;
export function isAmfiMfAllowed(entry: PublicMerchantRegistryEntry | null | undefined, row: RegistryLookupRow): boolean;
export function selectBestRegistryMatch(
  entries: PublicMerchantRegistryEntry[],
  row: RegistryLookupRow,
  options?: {country?: string},
): PublicMerchantRegistryEntry | null;
export function selectTopRegistryMatches(
  entries: PublicMerchantRegistryEntry[],
  row: RegistryLookupRow,
  options?: {country?: string; limit?: number},
): PublicMerchantRegistryEntry[];
export function lookupMerchantRegistryHints(
  db: {rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>} | null | undefined,
  rows: RegistryLookupRow[],
  options?: {country?: string; limit?: number},
): Promise<{hints: Map<number, PublicMerchantRegistryEntry[]>; failed: boolean}>;
export function lookupMerchantRegistryBatch(
  db: {rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>} | null | undefined,
  rows: RegistryLookupRow[],
  options?: {country?: string},
): Promise<Map<number, PublicMerchantRegistryEntry>>;
