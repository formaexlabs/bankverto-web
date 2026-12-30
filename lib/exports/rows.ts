import {transactionMeaning} from '../transaction-meaning.ts';

export type ExportDateBasis = 'posting' | 'value';

export function resolveExportDateBasis(raw: string | null | undefined): ExportDateBasis {
  return raw === 'value' ? 'value' : 'posting';
}

export function effectiveRowDate(row: Record<string, unknown>, dateBasis: ExportDateBasis = 'posting'): string {
  const valueDate = typeof row.value_date === 'string' ? row.value_date.trim() : '';
  const postingDate = typeof row.transaction_date === 'string' ? row.transaction_date.trim() : '';
  if (dateBasis === 'value' && /^\d{4}-\d{2}-\d{2}$/.test(valueDate)) {
    return valueDate;
  }
  return postingDate;
}

function parseScaledDecimal(raw: unknown): { scaled: bigint; decimals: number } | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const text = String(raw).trim();
  const match = /^(-?)(\d{1,16})(?:\.(\d{1,4}))?$/.exec(text);
  if (!match) return null;
  const sign = match[1] === '-' ? BigInt(-1) : BigInt(1);
  const whole = BigInt(match[2]);
  const fracRaw = match[3] ?? '';
  const frac = BigInt(fracRaw.padEnd(4, '0'));
  return { scaled: sign * (whole * BigInt(10000) + frac), decimals: fracRaw.length };
}

function formatScaledDecimal(scaled: bigint, minDecimals = 2): string {
  const negative = scaled < BigInt(0);
  const abs = negative ? -scaled : scaled;
  const whole = abs / BigInt(10000);
  const frac = String(abs % BigInt(10000)).padStart(4, '0');
  const trimmedFrac = frac.replace(/0+$/, '');
  const decimals = Math.max(minDecimals, trimmedFrac.length);
  return `${negative ? '-' : ''}${whole}.${frac.slice(0, decimals)}`;
}

/**
 * Normalizes exported rows into strict chronological order (oldest -> newest),
 * preserving intra-day statement sequence and verifying/computing running balances.
 */
export function normalizeChronologicalSnapshot<T extends Record<string, unknown>>(
  snapshot: readonly T[],
  options?: { dateBasis?: ExportDateBasis },
): T[] {
  if (!snapshot.length) return [];
  const dateBasis = options?.dateBasis ?? 'posting';
  const dated = snapshot.map((row, index) => ({
    row,
    index,
    date: effectiveRowDate(row, dateBasis),
  }));
  const validDates = dated.map(d => d.date).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const wasDescending = validDates.length >= 2 && validDates[0] > validDates[validDates.length - 1];

  dated.sort((a, b) => {
    if (a.date !== b.date) {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return a.date.localeCompare(b.date);
    }
    const aSeqRaw = a.row.statement_sequence;
    const bSeqRaw = b.row.statement_sequence;
    const aHasSeq = aSeqRaw !== null && aSeqRaw !== undefined && aSeqRaw !== '' && Number.isFinite(Number(aSeqRaw));
    const bHasSeq = bSeqRaw !== null && bSeqRaw !== undefined && bSeqRaw !== '' && Number.isFinite(Number(bSeqRaw));
    if (aHasSeq && bHasSeq) {
      const diff = Number(aSeqRaw) - Number(bSeqRaw);
      if (diff !== 0) return diff;
    }
    return wasDescending ? b.index - a.index : a.index - b.index;
  });

  let prevBalance: bigint | null = null;
  let balanceDecimals = 2;
  return dated.map(({ row }) => {
    const rawBalance = row.running_balance ?? row.balance;
    const parsedBalance = parseScaledDecimal(rawBalance);
    if (parsedBalance) {
      prevBalance = parsedBalance.scaled;
      balanceDecimals = Math.max(balanceDecimals, Math.min(4, parsedBalance.decimals || 2));
      if (row.running_balance === undefined && row.balance !== undefined) {
        return { ...row, running_balance: String(rawBalance) };
      }
      return row;
    }
    const parsedAmount = parseScaledDecimal(row.amount);
    if (prevBalance !== null && parsedAmount && (row.direction === 'credit' || row.direction === 'debit')) {
      const absAmount = parsedAmount.scaled < BigInt(0) ? -parsedAmount.scaled : parsedAmount.scaled;
      prevBalance = row.direction === 'credit' ? prevBalance + absAmount : prevBalance - absAmount;
      const computed = formatScaledDecimal(prevBalance, balanceDecimals);
      return { ...row, running_balance: computed };
    }
    return row;
  });
}

export const exportHeaders = [
  'Statement row',
  'Transaction date',
  'Transaction meaning',
  'Category',
  'Payment rail',
  'Debit (Dr)',
  'Credit (Cr)',
  'Running balance',
  'Reference / UTR',
  'Original bank narration',
];

export function transactionExportRow(
  row: Record<string, unknown>,
  lens: 'personal' | 'ca' = 'personal',
  options?: { dateBasis?: ExportDateBasis },
): unknown[] {
  const dateBasis = options?.dateBasis ?? 'posting';
  const meaning = transactionMeaning(row as Parameters<typeof transactionMeaning>[0], lens);
  const amount = row.amount ?? '';
  const displayDate = effectiveRowDate(row, dateBasis) || row.transaction_date;
  const rail = meaning.railLabel || railFallbackLabel(row.payment_rail) || '';
  const reference = meaning.reference || fallbackReference(row);
  const explicitCategory = typeof row.category_name === 'string' ? row.category_name.trim() : '';
  const txType = typeof row.transaction_type === 'string' ? row.transaction_type.trim() : '';
  return [
    row.statement_sequence,
    displayDate,
    meaning.title,
    explicitCategory || txType || meaning.inferredCategory || 'Uncategorized',
    rail,
    row.direction === 'debit' ? amount : '',
    row.direction === 'credit' ? amount : '',
    row.running_balance ?? row.balance ?? '',
    reference,
    row.merchant_raw ?? '',
  ];
}

const RAIL_LABELS: Record<string, string> = {
  upi: 'UPI', imps: 'IMPS', neft: 'NEFT', rtgs: 'RTGS', nach: 'NACH', bbps: 'BBPS', card: 'Card', atm: 'ATM',
  cheque: 'Cheque', interest: 'Interest', internet_banking: 'Online banking', bank_adjustment: 'Bank adjustment',
  ach: 'ACH', wire: 'Wire', sepa: 'SEPA', faster_payments: 'Faster Payments', bacs: 'BACS',
  direct_debit: 'Direct debit', standing_order: 'Standing order', pix: 'PIX', interac: 'Interac',
  paynow: 'PayNow', zelle: 'Zelle', other: 'Other',
};

function railFallbackLabel(value: unknown): string {
  return typeof value === 'string' ? RAIL_LABELS[value.trim().toLowerCase()] ?? '' : '';
}

/** Statement-printed identifier when the narration parser found none: the stored bank
 * reference first, then the first 9-18 digit token (UTR/RRN/EMI/mandate number) in the narration. */
function fallbackReference(row: Record<string, unknown>): string {
  const stored = typeof row.bank_reference === 'string' ? row.bank_reference.trim() : '';
  if (stored) return stored;
  const raw = typeof row.merchant_raw === 'string' ? row.merchant_raw : '';
  return /(?<![\d.])\d{9,18}(?![\d.])/.exec(raw)?.[0] ?? '';
}

export function sanitizeSpreadsheetText(value: unknown): string {
  const text = String(value ?? '');
  if (/^(?:[\t\r]|[\s\u0000-\u001f]*[=+\-@])/u.test(text) && !/^-?\d+(?:\.\d+)?$/.test(text)) {
    return "'" + text;
  }
  return text;
}

export function csvCell(value: unknown): string {
  const text = sanitizeSpreadsheetText(value);
  if (/^\d{11,}$/.test(text)) {
    return '"=""' + text + '"""';
  }
  return '"' + text.replace(/"/g, '""') + '"';
}
