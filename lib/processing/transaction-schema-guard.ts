export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ALLOWED_CATEGORY_SOURCES = new Set([
  'manual',
  'user',
  'rule',
  'ca_rule',
  'workspace_rule',
  'merchant_memory',
  'deterministic',
  'deterministic_event',
  'deterministic_merchant',
  'document_consistency',
  'document_linkage',
  'keyword',
  'suffix_rule',
  'ai',
  'llm',
  'semantic',
  'cloudflare_workers_ai',
  'fallback',
  'p2p_fallback',
  'default',
  'system',
  'import',
]);

export const ALLOWED_MERCHANT_NAME_SOURCES = new Set([
  'statement_evidence',
  'source_fragment',
  'document_evidence',
  'row_corroboration',
  'ai_humanized',
  'ai',
  'deterministic',
  'merchant_memory',
  'manual',
  'workspace_rule',
  'rule',
  'system',
  'import',
  'fallback',
]);

export const ALLOWED_HUMANIZED_SOURCES = new Set([
  'ai_gemma4',
  'ai',
  'deterministic',
  'workspace_rule',
  'manual_override',
  'manual',
  'merchant_memory',
  'system',
  'import',
]);

export const ALLOWED_PAYMENT_RAILS = new Set([
  'upi',
  'imps',
  'neft',
  'rtgs',
  'nach',
  'bbps',
  'aeps',
  'card',
  'atm',
  'cheque',
  'ach',
  'fednow',
  'rtp',
  'zelle',
  'wire',
  'faster_payments',
  'bacs',
  'chaps',
  'direct_debit',
  'standing_order',
  'sepa',
  'interac',
  'osko',
  'bpay',
  'paynow',
  'fast',
  'duitnow',
  'pix',
  'spei',
  'uae_fts',
  'wps',
  'sadad',
  'zengin',
  'internet_banking',
  'interest',
  'bank_adjustment',
  'other',
]);

export const ALLOWED_TRANSACTION_TYPES = new Set([
  'expense',
  'income',
  'transfer',
  'refund',
  'fee',
  'cash_withdrawal',
  'cash_deposit',
  'payment',
  'tax',
  'salary',
  'loan',
  'investment',
  'other',
]);

export const ALLOWED_IDENTITY_TYPES = new Set([
  'counterparty',
  'account',
  'location',
  'bank_event',
  'description',
  'entity',
  'merchant',
  'person',
  'other',
]);

export const ALLOWED_REVIEW_STATUSES = new Set([
  'unreviewed',
  'categorized',
  'approved',
  'exported',
]);

export const ALLOWED_CA_VOUCHER_TYPES = new Set(['Payment', 'Receipt', 'Contra']);
export const ALLOWED_VOUCHER_TYPES = new Set(['Payment', 'Receipt', 'Contra', 'Journal']);
export const ALLOWED_CASHFLOW_TYPES = new Set([
  'income',
  'expense',
  'investment_saving',
  'debt_repayment',
  'transfer_neutral',
]);
export const ALLOWED_TRANSACTION_INTENTS = new Set([
  'purchase',
  'transfer_in',
  'transfer_out',
  'salary',
  'refund',
  'emi',
  'subscription',
  'cash',
  'fee',
  'tax',
  'investment',
  'other',
]);

export const TEXT_LIMITS = {
  description: 1500,
  merchant_raw: 1500,
  merchant_name: 255,
  transaction_label: 200,
  label_rpc: 200,
  manual_description: 2000,
  category_rationale: 255,
  semantic_model: 128,
  purpose_context: 180,
  personal_subcategory: 80,
  ca_tally_primary_group: 80,
  ca_suggested_ledger: 120,
  semantic_counterparty: 72,
} as const;

export function isValidIsoCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function sanitizePositiveAmountString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!/^[0-9]{1,16}(?:\.[0-9]{1,4})?$/.test(cleaned)) return null;
  return Number(cleaned) > 0 ? cleaned : null;
}

export function sanitizeSignedDecimalString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/,/g, '').trim();
  return /^-?[0-9]{1,16}(?:\.[0-9]{1,4})?$/.test(cleaned) ? cleaned : null;
}

export function clampConfidence(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  const clamped = Math.max(0, Math.min(1, num));
  return Math.round(clamped * 10000) / 10000;
}

export function sanitizeText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen).trim() || null;
}

export function normalizeCategorySource(value: unknown, hasCategory: boolean): string | null {
  if (value === null || value === undefined) {
    return hasCategory ? 'ai' : null;
  }
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return hasCategory ? 'ai' : null;
  if (ALLOWED_CATEGORY_SOURCES.has(normalized)) return normalized;
  return hasCategory ? 'ai' : null;
}

export function normalizeMerchantNameSource(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return null;
  if (ALLOWED_MERCHANT_NAME_SOURCES.has(normalized)) return normalized;
  return 'ai_humanized';
}

export function normalizeHumanizedSource(value: unknown): string {
  if (value === null || value === undefined) return 'ai_gemma4';
  const normalized = String(value).trim().toLowerCase();
  if (ALLOWED_HUMANIZED_SOURCES.has(normalized)) return normalized;
  return 'ai_gemma4';
}

export function normalizePaymentRail(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim().toLowerCase();
  if (!raw) return null;
  if (ALLOWED_PAYMENT_RAILS.has(raw)) return raw;
  if (raw.includes('upi')) return 'upi';
  if (raw.includes('imps')) return 'imps';
  if (raw.includes('neft')) return 'neft';
  if (raw.includes('rtgs')) return 'rtgs';
  if (raw.includes('nach') || raw.includes('ecs') || raw.includes('autopay')) return 'nach';
  if (raw.includes('card') || raw.includes('pos') || raw.includes('ecom')) return 'card';
  if (raw.includes('atm') || raw.includes('cash')) return 'atm';
  if (raw.includes('cheque') || raw.includes('check')) return 'cheque';
  if (raw.includes('wire') || raw.includes('swift')) return 'wire';
  return 'other';
}

export function normalizeTransactionType(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return null;
  return ALLOWED_TRANSACTION_TYPES.has(normalized) ? normalized : 'other';
}

export function normalizeIdentityType(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return null;
  return ALLOWED_IDENTITY_TYPES.has(normalized) ? normalized : 'description';
}

export function normalizeCurrencyCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : null;
}

export function sanitizeSemanticCounterparty(value: unknown): string | null {
  const cleaned = sanitizeText(value, TEXT_LIMITS.semantic_counterparty);
  if (!cleaned || cleaned.length < 2) return null;
  if (/[@<>/\\|]/.test(cleaned)) return null;
  if (/[0-9]{4,}|([0-9][ -]*){6,}/.test(cleaned)) return null;
  return cleaned;
}

export type CheckpointRowInput = {
  date?: unknown;
  value_date?: unknown;
  description?: unknown;
  amount?: unknown;
  direction?: unknown;
  balance?: unknown;
  page?: unknown;
  pageRow?: unknown;
  currency?: unknown;
  label?: unknown;
  merchant_name?: unknown;
  merchant_name_source?: unknown;
  merchant_name_confidence?: unknown;
  payment_rail?: unknown;
  transaction_type?: unknown;
  identity_type?: unknown;
  category_id?: unknown;
  category_source?: unknown;
  category_confidence?: unknown;
  category_review_required?: unknown;
  category_rationale?: unknown;
  confidence?: unknown;
  review_required?: unknown;
  statement_sequence?: unknown;
  row_fingerprint?: unknown;
  bank_reference?: unknown;
};

export function sanitizeTransactionInsertRow(
  row: CheckpointRowInput,
  options?: { validCategoryIds?: ReadonlySet<string> | null },
): Record<string, unknown> {
  const safeDate = isValidIsoCalendarDate(row.date) ? row.date.trim() : null;
  const safeValueDate = isValidIsoCalendarDate(row.value_date) ? row.value_date.trim() : null;
  const safeDescription = sanitizeText(row.description, TEXT_LIMITS.description);
  const safeAmount = sanitizePositiveAmountString(row.amount);
  const safeDirection = row.direction === 'debit' || row.direction === 'credit' ? row.direction : null;
  const safeBalance = sanitizeSignedDecimalString(row.balance);
  const safeCurrency = normalizeCurrencyCode(row.currency);
  const safeLabel = sanitizeText(row.label, TEXT_LIMITS.label_rpc);
  const safeMerchantName = sanitizeText(row.merchant_name, TEXT_LIMITS.merchant_name);
  const safeMerchantSource = safeMerchantName ? normalizeMerchantNameSource(row.merchant_name_source) : null;

  let safeCategoryId: string | null = null;
  if (typeof row.category_id === 'string' && UUID_RE.test(row.category_id.trim())) {
    const candidate = row.category_id.trim();
    if (!options?.validCategoryIds || options.validCategoryIds.has(candidate)) {
      safeCategoryId = candidate;
    }
  }

  const out: Record<string, unknown> = {
    date: safeDate,
    ...(safeValueDate ? { value_date: safeValueDate } : {}),
    description: safeDescription,
    amount: safeAmount,
    direction: safeDirection,
    balance: safeBalance,
    page: typeof row.page === 'number' && Number.isInteger(row.page) && row.page >= 1 ? row.page : 1,
    pageRow: typeof row.pageRow === 'number' && Number.isInteger(row.pageRow) && row.pageRow >= 1 ? row.pageRow : 1,
    currency: safeCurrency,
    label: safeLabel,
  };

  if (typeof row.statement_sequence === 'number' && Number.isInteger(row.statement_sequence) && row.statement_sequence >= 1) {
    out.statement_sequence = row.statement_sequence;
  }
  if (typeof row.row_fingerprint === 'string' && /^[a-zA-Z0-9:_-]{8,128}$/.test(row.row_fingerprint.trim())) {
    out.row_fingerprint = row.row_fingerprint.trim();
  }
  const safeBankRef = sanitizeText(row.bank_reference, 120);
  if (safeBankRef) {
    out.bank_reference = safeBankRef;
  }

  if (safeMerchantName) {
    out.merchant_name = safeMerchantName;
    if (safeMerchantSource) out.merchant_name_source = safeMerchantSource;
  }
  const safeMerchantConfidence = clampConfidence(row.merchant_name_confidence);
  if (safeMerchantConfidence !== null) out.merchant_name_confidence = safeMerchantConfidence;

  const safeRail = normalizePaymentRail(row.payment_rail);
  if (safeRail) out.payment_rail = safeRail;

  const safeTxType = normalizeTransactionType(row.transaction_type);
  if (safeTxType) out.transaction_type = safeTxType;

  const safeIdentityType = normalizeIdentityType(row.identity_type);
  if (safeIdentityType) out.identity_type = safeIdentityType;

  const safeConfidence = clampConfidence(row.confidence);
  if (safeConfidence !== null) out.confidence = safeConfidence;

  if (safeCategoryId) {
    out.category_id = safeCategoryId;
    out.category_source = normalizeCategorySource(row.category_source, true);
    const catConf = clampConfidence(row.category_confidence);
    if (catConf !== null) out.category_confidence = catConf;
    if (typeof row.category_review_required === 'boolean') {
      out.category_review_required = row.category_review_required;
    }
    const rationale = sanitizeText(row.category_rationale, TEXT_LIMITS.category_rationale);
    if (rationale) out.category_rationale = rationale;
  }

  if (typeof row.review_required === 'boolean') {
    out.review_required = row.review_required;
  }

  return out;
}

export function sanitizeTransactionPatch(
  patch: Record<string, unknown>,
  options?: { validCategoryIds?: ReadonlySet<string> | null },
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...patch };

  if ('category_id' in out) {
    if (typeof out.category_id === 'string' && UUID_RE.test(out.category_id.trim())) {
      const id = out.category_id.trim();
      if (!options?.validCategoryIds || options.validCategoryIds.has(id)) {
        out.category_id = id;
      } else {
        out.category_id = null;
      }
    } else {
      out.category_id = null;
    }
  }

  const hasCat = 'category_id' in out ? Boolean(out.category_id) : true;
  if ('category_source' in out) {
    out.category_source = normalizeCategorySource(out.category_source, hasCat);
  }
  if ('merchant_name' in out) {
    out.merchant_name = sanitizeText(out.merchant_name, TEXT_LIMITS.merchant_name);
  }
  if ('merchant_name_source' in out) {
    out.merchant_name_source = normalizeMerchantNameSource(out.merchant_name_source);
  }
  if ('humanized_source' in out) {
    out.humanized_source = normalizeHumanizedSource(out.humanized_source);
  }
  if ('transaction_label' in out) {
    out.transaction_label = sanitizeText(out.transaction_label, TEXT_LIMITS.transaction_label);
  }
  if ('description' in out) {
    out.description = sanitizeText(out.description, TEXT_LIMITS.description);
  }
  if ('manual_description' in out) {
    out.manual_description =
      out.manual_description === null ? null : sanitizeText(out.manual_description, TEXT_LIMITS.manual_description);
  }
  if ('category_rationale' in out) {
    out.category_rationale = sanitizeText(out.category_rationale, TEXT_LIMITS.category_rationale);
  }
  if ('payment_rail' in out) {
    out.payment_rail = normalizePaymentRail(out.payment_rail);
  }
  if ('transaction_type' in out) {
    out.transaction_type = normalizeTransactionType(out.transaction_type);
  }
  if ('identity_type' in out) {
    out.identity_type = normalizeIdentityType(out.identity_type);
  }
  if ('ai_model' in out) {
    out.ai_model = sanitizeText(out.ai_model, TEXT_LIMITS.semantic_model);
  }
  if ('semantic_model' in out) {
    out.semantic_model = sanitizeText(out.semantic_model, TEXT_LIMITS.semantic_model);
  }
  if ('semantic_counterparty' in out) {
    out.semantic_counterparty = sanitizeSemanticCounterparty(out.semantic_counterparty);
  }
  if ('purpose_context' in out) {
    out.purpose_context = sanitizeText(out.purpose_context, TEXT_LIMITS.purpose_context);
  }
  if ('personal_subcategory' in out) {
    out.personal_subcategory = sanitizeText(out.personal_subcategory, TEXT_LIMITS.personal_subcategory);
  }
  if ('ca_tally_primary_group' in out) {
    out.ca_tally_primary_group = sanitizeText(out.ca_tally_primary_group, TEXT_LIMITS.ca_tally_primary_group);
  }
  if ('ca_suggested_ledger' in out) {
    out.ca_suggested_ledger = sanitizeText(out.ca_suggested_ledger, TEXT_LIMITS.ca_suggested_ledger);
  }
  if ('ca_voucher_type' in out && typeof out.ca_voucher_type === 'string' && !ALLOWED_CA_VOUCHER_TYPES.has(out.ca_voucher_type)) {
    out.ca_voucher_type = null;
  }
  if ('voucher_type' in out && typeof out.voucher_type === 'string' && !ALLOWED_VOUCHER_TYPES.has(out.voucher_type)) {
    out.voucher_type = null;
  }
  if ('personal_cashflow_type' in out && typeof out.personal_cashflow_type === 'string' && !ALLOWED_CASHFLOW_TYPES.has(out.personal_cashflow_type)) {
    out.personal_cashflow_type = null;
  }
  if ('transaction_intent' in out && typeof out.transaction_intent === 'string' && !ALLOWED_TRANSACTION_INTENTS.has(out.transaction_intent)) {
    out.transaction_intent = 'other';
  }
  if ('review_status' in out && typeof out.review_status === 'string' && !ALLOWED_REVIEW_STATUSES.has(out.review_status)) {
    out.review_status = 'unreviewed';
  }

  for (const key of [
    'confidence',
    'category_confidence',
    'merchant_name_confidence',
    'financial_confidence',
    'narration_confidence',
    'ai_confidence',
  ] as const) {
    if (key in out) {
      out[key] = clampConfidence(out[key]);
    }
  }

  return out;
}

/**
 * Partition statement rows along page boundaries into bounded batches (default 150 rows/chunk)
 * so massive 200-1,000+ page CA statements never exceed JSON payload or serverless time limits.
 */
export function chunkStatementRowsByPage<T extends { page?: unknown }>(
  rows: T[],
  maxRowsPerChunk = 150,
): T[][] {
  if (!rows.length) return [];
  const cap = Math.max(25, maxRowsPerChunk);
  if (rows.length <= cap) return [rows];

  // Group into whole pages first so page_row sequence per page is never split across chunk 0 and chunk 1
  const pageGroups: T[][] = [];
  let currentGroup: T[] = [];
  let currentPage: unknown = undefined;
  for (const row of rows) {
    if (currentGroup.length === 0) {
      currentPage = row.page;
      currentGroup.push(row);
    } else if (row.page === currentPage) {
      currentGroup.push(row);
    } else {
      pageGroups.push(currentGroup);
      currentGroup = [row];
      currentPage = row.page;
    }
  }
  if (currentGroup.length > 0) pageGroups.push(currentGroup);

  const chunks: T[][] = [];
  let activeChunk: T[] = [];
  for (const group of pageGroups) {
    if (activeChunk.length > 0 && activeChunk.length + group.length > cap) {
      chunks.push(activeChunk);
      activeChunk = [...group];
    } else {
      activeChunk.push(...group);
    }
  }
  if (activeChunk.length > 0) chunks.push(activeChunk);
  return chunks;
}
