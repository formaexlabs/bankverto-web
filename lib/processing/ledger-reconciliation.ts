import {isIndependentTransactionLine,scrubCrossRowNarrationBleed} from '../universal-narration-parser.ts';

export type ReconcilableRow = {
  statement_sequence?: number;
  page_number?: number | null;
  page?: number | null;
  transaction_date?: string | null;
  value_date?: string | null;
  direction?: 'debit' | 'credit' | string | null;
  amount?: number | string | null;
  running_balance?: number | string | null;
  description?: string | null;
  merchant_raw?: string | null;
  raw_text?: string | null;
  review_required?: boolean | null;
  review_reason?: string | null;
  missing_fields?: string[] | null;
  [key: string]: any;
};

export type PeriodHeaderRange = {
  startYear: number;
  startMonth: number;
  startDay: number;
  endYear: number;
  endMonth: number;
  endDay: number;
};

const SCALE = BigInt(10000);

export function parseScaledAmount(value: number | string | null | undefined): bigint | null {
  if (value === null || value === undefined || value === '') return null;
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const neg = cleaned.startsWith('-');
  const unsigned = neg ? cleaned.slice(1) : cleaned;
  const [whole, frac = ''] = unsigned.split('.');
  const paddedFrac = (frac + '0000').slice(0, 4);
  const scaled = BigInt(whole) * SCALE + BigInt(paddedFrac);
  return neg ? -scaled : scaled;
}

export function formatScaledAmount(scaled: bigint, decimals = 2): string {
  const neg = scaled < BigInt(0);
  const abs = neg ? -scaled : scaled;
  const whole = abs / SCALE;
  const frac = abs % SCALE;
  const fracStr = frac.toString().padStart(4, '0');
  const trimmed =
    decimals === 2 && fracStr.slice(2) === '00'
      ? fracStr.slice(0, 2)
      : fracStr.replace(/0+$/, '').padEnd(decimals, '0');
  return `${neg ? '-' : ''}${whole}.${trimmed}`;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function parseLooseDateToken(token: string): {year: number; month: number; day: number} | null {
  const t = token.trim();
  const dmyNum = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyNum) {
    const day = Number(dmyNum[1]);
    const month = Number(dmyNum[2]);
    let year = Number(dmyNum[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return {year, month, day};
    }
  }
  const iso = t.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return {year, month, day};
    }
  }
  const named = t.match(/^(\d{1,2})[-\s/]+([A-Za-z]{3,9})[-\s/,]+(\d{2,4})$/);
  if (named) {
    const day = Number(named[1]);
    const month = MONTH_NAME_MAP[named[2].toLowerCase()];
    let year = Number(named[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (month && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return {year, month, day};
    }
  }
  return null;
}

export function extractPeriodHeaderRange(headerText: string | null | undefined): PeriodHeaderRange | null {
  const text = String(headerText ?? '').trim();
  if (!text) return null;

  const rangeMatch = text.match(
    /(?:period|from|statement(?:\s+for)?)\s*[:\-]?\s*(\d{1,2}[-/\s.](?:\d{1,2}|[A-Za-z]{3,9})[-/\s.,]+\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2})\s*(?:to|-|–|—)\s*(\d{1,2}[-/\s.](?:\d{1,2}|[A-Za-z]{3,9})[-/\s.,]+\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2})/i,
  );
  if (rangeMatch) {
    const start = parseLooseDateToken(rangeMatch[1]);
    const end = parseLooseDateToken(rangeMatch[2]);
    if (start && end) {
      return {
        startYear: start.year,
        startMonth: start.month,
        startDay: start.day,
        endYear: end.year,
        endMonth: end.month,
        endDay: end.day,
      };
    }
  }

  const monthYear = text.match(/\b([A-Za-z]{3,9})[,\s-]+(20\d{2})\b/);
  if (monthYear) {
    const m = MONTH_NAME_MAP[monthYear[1].toLowerCase()];
    const y = Number(monthYear[2]);
    if (m) {
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return {startYear: y, startMonth: m, startDay: 1, endYear: y, endMonth: m, endDay: lastDay};
    }
  }

  return null;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function resolveMissingYearFromPeriod(
  rawDate: string | null | undefined,
  period: PeriodHeaderRange | null,
): string | null {
  const raw = String(rawDate ?? '').trim();
  if (!raw) return null;

  // Already a valid full YYYY-MM-DD date?
  const fullIso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (fullIso) {
    const y = Number(fullIso[1]);
    const m = Number(fullIso[2]);
    const d = Number(fullIso[3]);
    if (y >= 1990 && y <= 2100 && isValidCalendarDate(y, m, d)) return raw;
    if (!period) return null;
    return resolveMonthDayInPeriod(m, d, period);
  }

  if (!period) return null;

  // Partial DD/MM or DD-MMM without year
  const dmNumeric = raw.match(/^(\d{1,2})[-/.](\d{1,2})$/);
  if (dmNumeric) {
    return resolveMonthDayInPeriod(Number(dmNumeric[2]), Number(dmNumeric[1]), period);
  }
  const dmNamed = raw.match(/^(\d{1,2})[-\s/]+([A-Za-z]{3,9})$/);
  if (dmNamed) {
    const month = MONTH_NAME_MAP[dmNamed[2].toLowerCase()];
    if (month) return resolveMonthDayInPeriod(month, Number(dmNamed[1]), period);
  }

  return null;
}

function resolveMonthDayInPeriod(month: number, day: number, period: PeriodHeaderRange): string | null {
  const candidates: number[] = [];
  for (let y = period.startYear; y <= period.endYear; y++) {
    if (!isValidCalendarDate(y, month, day)) continue;
    const key = y * 10000 + month * 100 + day;
    const startKey = period.startYear * 10000 + period.startMonth * 100 + period.startDay;
    const endKey = period.endYear * 10000 + period.endMonth * 100 + period.endDay;
    if (key >= startKey && key <= endKey) {
      candidates.push(y);
    }
  }
  if (candidates.length === 1) {
    return formatIsoDate(candidates[0], month, day);
  }
  return null;
}

export function isLikelyOrphanContinuation(row: ReconcilableRow, previousRow?: ReconcilableRow | null): boolean {
  const text = String(row.merchant_raw ?? row.description ?? '').trim();
  if (!text) return false;
  if (isIndependentTransactionLine(row, previousRow)) return false;

  const hasValidDate = Boolean(row.transaction_date && /^\d{4}-\d{2}-\d{2}$/.test(String(row.transaction_date)));
  const hasValidDirection = row.direction === 'debit' || row.direction === 'credit';
  // Missing amount + at least one other mandatory field missing (or explicit continuation cue)
  if (!hasValidDate || !hasValidDirection) return true;
  if (/^(?:sweep\s+transfer|broken\s+existing|neft\s*[-–]|rtgs\s*[-–]|imps\s*[-–]|ref\s*no|utr|rrn)/i.test(text)) {
    return true;
  }
  return false;
}

export function stitchContinuationRows<T extends ReconcilableRow>(rows: T[]): T[] {
  const result: T[] = [];
  for (const row of rows) {
    const clone: T = {...row};
    if (result.length > 0 && isLikelyOrphanContinuation(clone, result[result.length - 1])) {
      const parent = result[result.length - 1];
      const parentPage = parent.page_number ?? parent.page ?? null;
      const currentPage = clone.page_number ?? clone.page ?? null;
      const adjacentPage =
        parentPage === null || currentPage === null || currentPage === parentPage || currentPage === parentPage + 1;

      if (adjacentPage) {
        const extraDesc = String(clone.description ?? clone.merchant_raw ?? '').trim();
        const extraRaw = String(clone.merchant_raw ?? clone.description ?? '').trim();
        if (extraDesc) {
          parent.description = `${String(parent.description ?? '').trim()} ${extraDesc}`.trim();
        }
        if (extraRaw) {
          parent.merchant_raw = `${String(parent.merchant_raw ?? parent.description ?? '').trim()} ${extraRaw}`.trim();
        }
        // Carry forward running balance only if parent omitted it and continuation printed the line's balance
        if (parent.running_balance == null && clone.running_balance != null) {
          parent.running_balance = clone.running_balance;
        }
        continue;
      }
    }
    result.push(clone);
  }
  const scrubbed = scrubCrossRowNarrationBleed(result);
  return scrubbed.map((r, index) => ({
    ...r,
    statement_sequence: index + 1,
  }));
}

export function detectNarrationDirectionCue(text: string): 'debit' | 'credit' | null {
  const s = String(text ?? '').trim();
  if (!s) return null;
  const creditMatch =
    /\b(?:sweep\s+transfer\s+from|broken\s+existing\s+term\s+deposit|int\.?\s*pd|interest\s+credited|refund|reversal|cashback|salary\s+cr(?:edit)?|neft\s+cr|imps\s+cr|rtgs\s+cr|upi\/cr|nach\s+cr|by\s+clearing|by\s+cash|by\s+transfer)\b/i.test(
      s,
    );
  const debitMatch =
    /\b(?:sweep\s+transfer\s+to|atm\s*(?:wdl|cash|withdrawal)|cash\s+withdrawal|upi\/dr|neft\s+dr|imps\s+dr|rtgs\s+dr|nach\s+dr|debit\s+card\s+fee|sms\s+ch(?:ar)?g|to\s+clearing|paid\s+to)\b/i.test(
      s,
    );
  if (creditMatch && !debitMatch) return 'credit';
  if (debitMatch && !creditMatch) return 'debit';
  return null;
}

export function inferContextDirection(params: {
  row: ReconcilableRow;
  prevBalanceScaled: bigint | null;
}): 'debit' | 'credit' | null {
  const {row, prevBalanceScaled} = params;
  if (row.direction === 'debit' || row.direction === 'credit') {
    return row.direction;
  }

  const cue = detectNarrationDirectionCue(String(row.merchant_raw ?? row.description ?? ''));
  const amountScaled = parseScaledAmount(row.amount);
  const currentBalanceScaled = parseScaledAmount(row.running_balance);

  if (prevBalanceScaled !== null && currentBalanceScaled !== null && amountScaled !== null && amountScaled > BigInt(0)) {
    const delta = currentBalanceScaled - prevBalanceScaled;
    if (delta === amountScaled && cue !== 'debit') return 'credit';
    if (delta === -amountScaled && cue !== 'credit') return 'debit';
  }

  if (cue) return cue;
  return null;
}

export type StatementBalanceAudit = {
  reconciled: boolean;
  openingCheck: 'matched' | 'mismatch' | 'unavailable';
  closingCheck: 'matched' | 'mismatch' | 'unavailable';
  netChangeCheck: 'matched' | 'unavailable';
  computedCredits: string;
  computedDebits: string;
  rowBalanceMismatches: number[];
  missingBalanceDelta: string | null;
};

export function reconcileAndAuditStatementRows<T extends ReconcilableRow>(params: {
  rows: T[];
  headerText?: string | null;
  openingBalance?: number | string | null;
  closingBalance?: number | string | null;
  reportedCredits?: number | string | null;
  reportedDebits?: number | string | null;
}): {
  rows: T[];
  audit: StatementBalanceAudit;
} {
  const periodRange = extractPeriodHeaderRange(params.headerText);
  const stitched = stitchContinuationRows(params.rows);

  const openingScaled = parseScaledAmount(params.openingBalance);
  const closingScaled = parseScaledAmount(params.closingBalance);
  const reportedCreditsScaled = parseScaledAmount(params.reportedCredits);
  const reportedDebitsScaled = parseScaledAmount(params.reportedDebits);

  let prevBalanceScaled = openingScaled;
  let totalCreditsScaled = BigInt(0);
  let totalDebitsScaled = BigInt(0);
  const rowBalanceMismatches: number[] = [];
  let hasInvalidMandatoryRow = false;

  const normalizedRows = stitched.map((row, idx) => {
    const updated: T = {...row};

    // Context-backed missing year recovery (never blind guessing)
    const dateVal = resolveMissingYearFromPeriod(updated.transaction_date, periodRange);
    if (dateVal) {
      updated.transaction_date = dateVal;
    }

    // Context-backed direction recovery (narration cues + balance delta)
    const resolvedDir = inferContextDirection({row: updated, prevBalanceScaled});
    if (resolvedDir) {
      updated.direction = resolvedDir;
    }

    const amountScaled = parseScaledAmount(updated.amount);
    const balScaled = parseScaledAmount(updated.running_balance);
    const hasValidDate = Boolean(updated.transaction_date && /^\d{4}-\d{2}-\d{2}$/.test(String(updated.transaction_date)));
    const hasValidDir = updated.direction === 'debit' || updated.direction === 'credit';
    const hasValidAmt = amountScaled !== null && amountScaled > BigInt(0);
    const hasDesc = Boolean(String(updated.description ?? updated.merchant_raw ?? '').trim());

    if (!hasValidDate || !hasValidDir || !hasValidAmt || !hasDesc) {
      hasInvalidMandatoryRow = true;
    }

    if (hasValidDir && amountScaled !== null && amountScaled > BigInt(0)) {
      if (updated.direction === 'credit') totalCreditsScaled += amountScaled;
      else totalDebitsScaled += amountScaled;

      if (prevBalanceScaled !== null && balScaled !== null) {
        const expected =
          updated.direction === 'credit'
            ? prevBalanceScaled + amountScaled
            : prevBalanceScaled - amountScaled;
        if (expected !== balScaled) {
          rowBalanceMismatches.push(updated.statement_sequence ?? idx + 1);
        }
      }
    }

    if (balScaled !== null) {
      prevBalanceScaled = balScaled;
    } else if (prevBalanceScaled !== null && hasValidDir && amountScaled !== null && amountScaled > BigInt(0)) {
      prevBalanceScaled =
        updated.direction === 'credit'
          ? prevBalanceScaled + amountScaled
          : prevBalanceScaled - amountScaled;
    }

    return updated;
  });

  let openingCheck: 'matched' | 'mismatch' | 'unavailable' = 'unavailable';
  let closingCheck: 'matched' | 'mismatch' | 'unavailable' = 'unavailable';
  let netChangeCheck: 'matched' | 'unavailable' = 'unavailable';
  let reconciled = false;
  let missingBalanceDelta: string | null = null;
  const toleranceScaled = BigInt(100); // 0.01

  if (openingScaled !== null && closingScaled !== null && normalizedRows.length > 0) {
    const computedClosing = openingScaled + totalCreditsScaled - totalDebitsScaled;
    const delta = closingScaled - computedClosing;
    const absDelta = delta < BigInt(0) ? -delta : delta;
    const creditsMatch = reportedCreditsScaled === null || reportedCreditsScaled === totalCreditsScaled;
    const debitsMatch = reportedDebitsScaled === null || reportedDebitsScaled === totalDebitsScaled;
    if (!hasInvalidMandatoryRow && absDelta <= toleranceScaled && rowBalanceMismatches.length === 0 && creditsMatch && debitsMatch) {
      reconciled = true;
      openingCheck = 'matched';
      closingCheck = 'matched';
      netChangeCheck = 'matched';
    } else if (absDelta > toleranceScaled || rowBalanceMismatches.length > 0) {
      closingCheck = absDelta > toleranceScaled ? 'mismatch' : 'unavailable';
      missingBalanceDelta = formatScaledAmount(delta, 2);
    }
  }

  // Auto-approve rows with complete mandatory fields when math reconciles; quarantine only genuinely unresolvable rows
  const finalizedRows = normalizedRows.map((row) => {
    const amountScaled = parseScaledAmount(row.amount);
    const valid =
      Boolean(row.transaction_date && /^\d{4}-\d{2}-\d{2}$/.test(String(row.transaction_date))) &&
      (row.direction === 'debit' || row.direction === 'credit') &&
      amountScaled !== null &&
      amountScaled > BigInt(0) &&
      Boolean(String(row.description ?? row.merchant_raw ?? '').trim());
    if (reconciled && valid) {
      return {...row, review_required: false};
    }
    if (!valid) {
      return {...row, review_required: true};
    }
    return row;
  });

  return {
    rows: finalizedRows,
    audit: {
      reconciled,
      openingCheck,
      closingCheck,
      netChangeCheck,
      computedCredits: formatScaledAmount(totalCreditsScaled, 2),
      computedDebits: formatScaledAmount(totalDebitsScaled, 2),
      rowBalanceMismatches,
      missingBalanceDelta,
    },
  };
}
