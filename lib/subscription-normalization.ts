const RAIL_PREFIX_RE =
  /^(?:(?:upi|imps|neft|rtgs|ach|nach|ecs|pos|card|debit\s+card|credit\s+card|wallet|bank|auto\s*-?\s*pay|autopay|mandate|standing\s+instruction|si|bill)\s+(?:payment|transfer|purchase|debit|charge|settlement|autopay|mandate)?\s*(?:sent|received)?\s*(?:to|from|at|via|for|on)?|(?:spent\s+on|paid\s+to|paid\s+at|payment\s+to|payment\s+from|transfer\s+to|transfer\s+from|received\s+from))\s*[:\-–—/]?\s*/i;

const DOMAIN_SUFFIX_RE =
  /\.(?:com|in|co\.in|net|org|io|app|ai|biz|co|uk|us|me|dev)(?=$|[\s)/])/gi;

const HANDLE_PARENS_RE = /\s*\([^)]*@[a-z0-9._-]+\)\s*$/i;
const VPA_HANDLE_RE = /\s*@[a-z0-9._-]+\s*$/i;

export function normalizeSubscriptionCounterparty(rawName: string): {
  displayName: string;
  canonicalKey: string;
} {
  let cleaned = String(rawName || '').trim().replace(/\s+/g, ' ');
  for (let i = 0; i < 3; i++) {
    const stripped = cleaned.replace(RAIL_PREFIX_RE, '').trim();
    if (stripped === cleaned) break;
    cleaned = stripped;
  }

  cleaned = cleaned
    .replace(HANDLE_PARENS_RE, '')
    .replace(VPA_HANDLE_RE, '')
    .replace(DOMAIN_SUFFIX_RE, '')
    .replace(/[\s/|\-–—]+$/g, '')
    .replace(/^[\s/|\-–—]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    cleaned = String(rawName || '').trim() || 'Unknown';
  }

  const canonicalKey = cleaned
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'UNKNOWN';

  return {
    displayName: cleaned,
    canonicalKey,
  };
}

export type RecurringInsightRow = {
  merchant_name: string;
  currency: string;
  is_subscription: boolean;
  is_recurring: boolean;
  transaction_count: number;
  average_amount: number | string;
  min_amount: number | string;
  max_amount: number | string;
  latest_amount: number | string;
  previous_amount: number | string | null;
  latest_date: string;
  previous_date: string | null;
  interval_days: number | string | null;
};

export function mergeSubscriptionInsights<T extends RecurringInsightRow>(
  insights: T[],
  suppressedKeys: Set<string> = new Set(),
): T[] {
  const groups = new Map<string, T & { _totalWeight: number; _weightedSum: number }>();

  for (const row of insights) {
    const norm = normalizeSubscriptionCounterparty(row.merchant_name);
    if (suppressedKeys.has(norm.canonicalKey)) continue;
    const rawKey = String(row.merchant_name || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_');
    if (suppressedKeys.has(rawKey)) continue;

    const currency = (row.currency || 'INR').toUpperCase();
    const groupKey = `${norm.canonicalKey}::${currency}`;
    const txCount = Math.max(1, Number(row.transaction_count || 1));
    const avg = Number(row.average_amount || 0);
    const minAmt = Number(row.min_amount ?? avg);
    const maxAmt = Number(row.max_amount ?? avg);

    const existing = groups.get(groupKey);
    if (!existing) {
      groups.set(groupKey, {
        ...row,
        merchant_name: norm.displayName,
        currency,
        _totalWeight: txCount,
        _weightedSum: avg * txCount,
      });
      continue;
    }

    const totalWeight = existing._totalWeight + txCount;
    const weightedSum = existing._weightedSum + avg * txCount;
    const existingLatest = String(existing.latest_date || '');
    const rowLatest = String(row.latest_date || '');
    const rowIsNewer = rowLatest > existingLatest;

    const latestAmount = rowIsNewer ? row.latest_amount : existing.latest_amount;
    const previousAmount = rowIsNewer
      ? (row.previous_amount ?? existing.latest_amount)
      : (existing.previous_amount ?? row.latest_amount);
    const latestDate = rowIsNewer ? row.latest_date : existing.latest_date;
    const previousDate = rowIsNewer
      ? (row.previous_date ?? existing.latest_date)
      : (existing.previous_date ?? row.latest_date);

    groups.set(groupKey, {
      ...existing,
      merchant_name: norm.displayName.length >= existing.merchant_name.length ? existing.merchant_name : norm.displayName,
      is_subscription: existing.is_subscription || row.is_subscription,
      is_recurring: existing.is_recurring || row.is_recurring,
      transaction_count: totalWeight,
      average_amount: Number((weightedSum / totalWeight).toFixed(2)),
      min_amount: Math.min(Number(existing.min_amount), minAmt),
      max_amount: Math.max(Number(existing.max_amount), maxAmt),
      latest_amount: latestAmount,
      previous_amount: previousAmount,
      latest_date: latestDate,
      previous_date: previousDate,
      interval_days: existing.interval_days ?? row.interval_days,
      _totalWeight: totalWeight,
      _weightedSum: weightedSum,
    });
  }

  return [...groups.values()]
    .map(({ _totalWeight: _tw, _weightedSum: _ws, ...rest }) => rest as unknown as T)
    .sort((a, b) => String(b.latest_date || '').localeCompare(String(a.latest_date || '')));
}
