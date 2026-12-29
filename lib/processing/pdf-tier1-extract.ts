import {assessPdfPageTextSanity} from './pdf-text-sanity.ts';

export type Tier1Row = [
  date: string | null,
  narration: string | null,
  amount: string | null,
  balance: string | null,
];

export type Tier1ExtractedPage = {
  rows: Tier1Row[];
  currency: string | null;
  openingBalance: string | null;
  closingBalance: string | null;
  broughtForwardBalance?: string;
  columnLayout?: string[];
  pageBalances?: Array<[string, string]>;
  coverage: 'transactions' | 'no_transactions';
  extractionTier: 'tier1_native';
};

export type Tier1PageReason =
  | 'ok'
  | 'text_sanity_empty'
  | 'text_sanity_mojibake_chars'
  | 'text_sanity_low_alphanumeric_ratio'
  | 'text_sanity_no_financial_patterns'
  | 'no_column_layout'
  | 'no_rows_parsed'
  | 'invalid_row_date'
  | 'invalid_row_amount'
  | 'balance_mismatch'
  | 'unpdf_error';

export type TextItemBox = {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PositionedLine = {
  y: number;
  items: TextItemBox[];
  text: string;
};

export type ColumnRole =
  | 'date'
  | 'value_date'
  | 'narration'
  | 'ref'
  | 'debit'
  | 'credit'
  | 'amount'
  | 'drcr'
  | 'balance';

export type ColumnSpec = {
  role: ColumnRole;
  header: string;
  xStart: number;
  xEnd: number;
  xCenter: number;
};

export type DetectedColumnMap = {
  headers: string[];
  columns: ColumnSpec[];
  hasSplitDebitCredit: boolean;
};

export type Tier1PageResult = {
  pageNumber: number;
  pdfPageNumber: number;
  pageCount: number;
  rawText: string;
  saneText: boolean;
  tier2Required: boolean;
  reason: Tier1PageReason;
  balanceCheckedPairs: number;
  balanceMismatchDetail: string | null;
  statementHeader: string;
  columnMap: DetectedColumnMap | null;
  extracted: Tier1ExtractedPage | null;
};

/** Feature toggle for Tier 1 deterministic PDF text extraction (default ON). */
export function isTier1NativePdfEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = String(env.BANKVERTO_PDF_TIER1_NATIVE ?? '').trim().toLowerCase();
  return flag !== '0' && flag !== 'false' && flag !== 'off';
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function isValidIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

/** Parses Indian bank statement dates (DD/MM/YYYY, DD-MMM-YYYY, DD MMM YY, YYYY-MM-DD). */
export function parseIndianStatementDate(raw: string): string | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;

  // DD-MMM-YYYY / DD MMM YYYY / DD/MMM/YY / DD-MMM-YY (e.g. 05-Jan-2026, 05 Jan 26)
  const dMonY = /^(\d{1,2})[\s/.-]+([A-Za-z]{3,9})[\s/.-]+(\d{2}|\d{4})(?:\s|$)/.exec(value);
  if (dMonY) {
    const day = Number(dMonY[1]);
    const month = MONTH_MAP[dMonY[2].toLowerCase()];
    const rawYear = Number(dMonY[3]);
    const year = dMonY[3].length === 2 ? 2000 + rawYear : rawYear;
    if (month) return isValidIsoDate(year, month, day);
  }

  // YYYY-MM-DD
  const ymd = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\s|$)/.exec(value);
  if (ymd) {
    return isValidIsoDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Indian convention: DMY)
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:\s|$)/.exec(value);
  if (dmy) {
    const first = Number(dmy[1]);
    const second = Number(dmy[2]);
    const rawYear = Number(dmy[3]);
    const year = dmy[3].length === 2 ? 2000 + rawYear : rawYear;
    // If second > 12 and first <= 12, it's clearly MDY; otherwise DMY for Indian statements.
    const [day, month] = second > 12 && first <= 12 ? [second, first] : [first, second];
    return isValidIsoDate(year, month, day);
  }

  return null;
}

const AMOUNT_TOKEN_RE = /^([+-]?)\s*(?:₹|INR|Rs\.?|\$|€|£)?\s*([+-]?)\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,4})?|\d+(?:\.\d{1,4})?|\.\d{1,4})\s*(DR|CR|\(DR\)|\(CR\))?\.?$/i;

/** Parses a decimal monetary token into a normalized signed decimal string (no commas). */
export function parseMoneyToken(raw: string): { decimal: string; explicitMarker: 'dr' | 'cr' | null } | null {
  const cleaned = String(raw ?? '').trim().replace(/^−/, '-').replace(/^\(\s*(.+?)\s*(DR|CR)\.?\s*\)$/i, '$1 $2');
  if (!cleaned || cleaned === '-' || cleaned === '--' || cleaned === '—') return null;
  // Require decimal point for standalone numbers to avoid mistaking cheque/ref numbers for amounts.
  const match = AMOUNT_TOKEN_RE.exec(cleaned);
  if (!match) return null;
  const sign = match[1] === '-' || match[2] === '-' ? '-' : '';
  const rawNum = match[3].replaceAll(',', '');
  const numPart = rawNum.startsWith('.') ? `0${rawNum}` : rawNum;
  if (!/^\d+(?:\.\d{1,4})?$/.test(numPart)) return null;
  // Must have a decimal point (e.g. 123.45 or 0.00) or explicit DR/CR marker
  const markerRaw = match[4]?.replace(/[()]/g, '').toLowerCase() ?? '';
  const explicitMarker: 'dr' | 'cr' | null = markerRaw === 'dr' ? 'dr' : markerRaw === 'cr' ? 'cr' : null;
  if (!numPart.includes('.') && !explicitMarker) return null;
  const normalized = numPart.includes('.') ? numPart : `${numPart}.00`;
  const [whole] = normalized.split('.');
  if (whole.length > 16) return null;
  if (explicitMarker === 'dr') return { decimal: `-${normalized}`, explicitMarker };
  if (explicitMarker === 'cr') return { decimal: normalized, explicitMarker };
  return { decimal: `${sign}${normalized}`, explicitMarker: null };
}

/** Exact integer paise/cents conversion without floating-point rounding drift. */
function decimalToMinorUnits(value: string | null): bigint | null {
  if (!value) return null;
  const m = /^(-?)(\d+)(?:\.(\d{1,4}))?$/.exec(value.trim());
  if (!m) return null;
  const neg = m[1] === '-';
  const whole = BigInt(m[2]);
  const fracRaw = (m[3] ?? '').padEnd(2, '0').slice(0, 2);
  const frac = BigInt(fracRaw || '0');
  const abs = whole * BigInt(100) + frac;
  return neg ? -abs : abs;
}

/** Groups PDF.js text content items into top-to-bottom physical lines sorted left-to-right. */
export function groupItemsIntoLines(items: TextItemBox[], yTolerance = 2.6): PositionedLine[] {
  const valid = items
    .map((item) => ({
      str: String(item.str ?? '').replace(/\s+/g, ' ').trim(),
      x: Number(item.x),
      y: Number(item.y),
      width: Math.max(0, Number(item.width) || 0),
      height: Math.max(0, Number(item.height) || 0),
    }))
    .filter((item) => item.str.length > 0 && Number.isFinite(item.x) && Number.isFinite(item.y));

  if (!valid.length) return [];

  // Sort by descending Y (PDF origin is bottom-left), then ascending X.
  valid.sort((a, b) => (Math.abs(b.y - a.y) > yTolerance ? b.y - a.y : a.x - b.x));

  const lines: PositionedLine[] = [];
  for (const item of valid) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - item.y) <= yTolerance) {
      last.items.push(item);
      // Running average Y keeps slightly slanted baselines together.
      last.y = (last.y * (last.items.length - 1) + item.y) / last.items.length;
    } else {
      lines.push({ y: item.y, items: [item], text: '' });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    line.text = line.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
  }
  return lines;
}

function classifyHeaderText(text: string): ColumnRole | null {
  const lower = text.toLowerCase().replace(/[^a-z0-9\s/().-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!lower) return null;
  if (/\b(?:value\s*date|val\s*date|v\.?\s*date|posting\s*date)\b/.test(lower)) return 'value_date';
  if (/\b(?:txn\s*date|transaction\s*date|tran\s*date|trans\s*date|date)\b/.test(lower)) return 'date';
  if (/\b(?:particulars|narration|description|transaction\s*details|details|remarks|memo)\b/.test(lower)) return 'narration';
  if (/\b(?:chq|cheque|ref\s*no|utr|instrument|cheque\s*no|reference)\b/.test(lower)) return 'ref';
  if (/\b(?:running\s*balance|closing\s*balance|available\s*balance|balance|bal)\b/.test(lower)) return 'balance';
  if (/\b(?:withdrawal|withdrawals|debit|debits|paid\s*out|money\s*out)\b/.test(lower) || lower === 'dr') return 'debit';
  if (/\b(?:deposit|deposits|credit|credits|paid\s*in|money\s*in)\b/.test(lower) || lower === 'cr') return 'credit';
  if (/\b(?:dr\s*\/\s*cr|cr\s*\/\s*dr|type|mode)\b/.test(lower)) return 'drcr';
  if (/\b(?:amount|amt|txn\s*amount|transaction\s*amount)\b/.test(lower)) return 'amount';
  return null;
}

/** Detects a 1-line or 2-line wrapped statement table header row and computes column X boundaries. */
export function detectColumnHeader(lines: PositionedLine[]): { lineIndex: number; topLineIndex: number; columnMap: DetectedColumnMap } | null {
  const buildMergedFromLine = (line: PositionedLine) => {
    const merged: Array<{ text: string; x: number; xEnd: number; role: ColumnRole | null }> = [];
    for (const item of line.items) {
      const prev = merged[merged.length - 1];
      const gap = prev ? item.x - prev.xEnd : Infinity;
      const singleRole = classifyHeaderText(item.str);
      if (prev && gap >= -1 && gap <= 8 && !prev.role && !singleRole) {
        const combinedText = `${prev.text} ${item.str}`;
        const combinedRole = classifyHeaderText(combinedText);
        if (combinedRole) {
          prev.text = combinedText;
          prev.xEnd = Math.max(prev.xEnd, item.x + item.width);
          prev.role = combinedRole;
          continue;
        }
      }
      merged.push({
        text: item.str,
        x: item.x,
        xEnd: item.x + item.width,
        role: singleRole,
      });
    }
    return merged;
  };

  const finalizeColumnMap = (
    merged: Array<{ text: string; x: number; xEnd: number; role: ColumnRole | null }>,
    topLineIndex: number,
    bottomLineIndex: number,
  ): { lineIndex: number; topLineIndex: number; columnMap: DetectedColumnMap } | null => {
    const matched = merged.filter((m): m is typeof m & { role: ColumnRole } => m.role !== null);
    const roles = new Set(matched.map((m) => m.role));
    const hasDate = roles.has('date');
    const hasNarration = roles.has('narration');
    const hasMoney = roles.has('debit') || roles.has('credit') || roles.has('amount');
    if (!hasDate || !hasNarration || !hasMoney) return null;

    // Deduplicate identical roles by keeping the first occurrence (prefer txn date over value date).
    const deduped: Array<{ text: string; x: number; xEnd: number; role: ColumnRole }> = [];
    const seen = new Set<ColumnRole>();
    for (const col of matched) {
      if (seen.has(col.role)) continue;
      seen.add(col.role);
      deduped.push(col);
    }

    // Build contiguous X bounds between neighboring column edges.
    // Centered/indented narration headers (e.g. "Particulars" at x=200) often sit right of
    // left-aligned narration text (x=152), so narration expands leftward toward the preceding
    // date/value-date right edge instead of clipping at the header midpoint.
    const columns: ColumnSpec[] = deduped.map((col, idx) => {
      const prev = deduped[idx - 1];
      const next = deduped[idx + 1];
      let xStart = prev ? (prev.xEnd + col.x) / 2 : 0;
      let xEnd = next ? (col.xEnd + next.x) / 2 : Number.POSITIVE_INFINITY;
      if (col.role === 'narration' && prev && col.x - prev.xEnd > 24) {
        xStart = prev.xEnd + 6;
      }
      if (next?.role === 'narration' && next.x - col.xEnd > 24) {
        xEnd = col.xEnd + 6;
      }
      if (col.role === 'narration' && next && next.x - col.xEnd > 24) {
        xEnd = next.x - 6;
      }
      if (prev?.role === 'narration' && col.x - prev.xEnd > 24) {
        xStart = col.x - 6;
      }
      return {
        role: col.role,
        header: col.text.trim(),
        xStart,
        xEnd,
        xCenter: (col.x + col.xEnd) / 2,
      };
    });

    return {
      topLineIndex,
      lineIndex: bottomLineIndex,
      columnMap: {
        headers: deduped.map((c) => c.text.trim()),
        columns,
        hasSplitDebitCredit: roles.has('debit') && roles.has('credit'),
      },
    };
  };

  for (let i = 0; i < Math.min(lines.length, 45); i++) {
    const line = lines[i];
    const baseMerged = buildMergedFromLine(line);
    const single = finalizeColumnMap(baseMerged, i, i);
    if (single) return single;

    // Try merging with the immediately following line when vertically adjacent (2-line wrapped headers
    // like "Transaction" / "Date", "Cheque" / "No", "Withdrawal" / "Amt", "Closing" / "Balance").
    const next = lines[i + 1];
    if (!next) continue;
    const baseHeight = Math.max(...line.items.map((it) => it.height || 10), 8);
    const maxVerticalGap = Math.max(14, Math.min(20, baseHeight * 1.8));
    if (Math.abs(line.y - next.y) > maxVerticalGap) continue;
    // Never merge a data row (containing a date or decimal amount) into a header.
    if (next.items.some((it) => parseIndianStatementDate(it.str) || parseMoneyToken(it.str))) continue;
    if (next.items.length > 6) continue;

    const twoLine = baseMerged.map((m) => ({ ...m }));
    let mergedAny = false;
    for (const sub of next.items) {
      // Find the closest column header on the top line whose X span overlaps or is within 25 pts.
      let bestIdx = -1;
      let bestDist = Infinity;
      const subCenter = sub.x + sub.width / 2;
      for (let j = 0; j < twoLine.length; j++) {
        const top = twoLine[j];
        const topCenter = (top.x + top.xEnd) / 2;
        const overlaps = sub.x <= top.xEnd + 18 && sub.x + sub.width >= top.x - 18;
        const dist = Math.abs(subCenter - topCenter);
        if (overlaps && dist < bestDist && dist <= 40) {
          bestDist = dist;
          bestIdx = j;
        }
      }
      if (bestIdx >= 0) {
        const target = twoLine[bestIdx];
        const combinedText = `${target.text} ${sub.str}`.replace(/\s+/g, ' ').trim();
        const combinedRole = classifyHeaderText(combinedText);
        if (combinedRole) {
          target.text = combinedText;
          target.x = Math.min(target.x, sub.x);
          target.xEnd = Math.max(target.xEnd, sub.x + sub.width);
          target.role = combinedRole;
          mergedAny = true;
        }
      }
    }
    if (mergedAny) {
      const wrapped = finalizeColumnMap(twoLine, i, i + 1);
      if (wrapped) return wrapped;
    }
  }
  return null;
}

const STOP_LINE_RE = /^(?:page\s+\d+\s*(?:of|\/)\s*\d+|statement\s+summary|account\s+summary|total\b|grand\s+total|opening\s+balance|closing\s+balance|brought\s+forward|carried\s+forward|end\s+of\s+statement|generated\s+on|printed\s+on|computer\s+generated|this\s+is\s+a\s+system|registered\s+office|corporate\s+office|customer\s+care|disclaimer\b|note\s*:|terms\s*(?:&|and)\s*conditions|\*{3,}|-{5,}|={5,})/i;
const SUMMARY_LABEL_OPENING_RE = /\b(?:opening|beginning|starting)\s+balance\b/i;
const SUMMARY_LABEL_CLOSING_RE = /\b(?:closing|ending|final)\s+balance\b/i;
const SUMMARY_LABEL_BF_RE = /\b(?:brought\s+forward|b\/f|balance\s+b\/f)\b/i;

function extractCurrencyHint(text: string): string | null {
  if (/₹|\bINR\b|\bRs\.?\s*\d/i.test(text)) return 'INR';
  if (/\b(?:IDFC\s+FIRST|HDFC\s+BANK|ICICI\s+BANK|STATE\s+BANK\s+OF\s+INDIA|AXIS\s+BANK|KOTAK\s+MAHINDRA|YES\s+BANK|INDUSIND|PNB|BANK\s+OF\s+BARODA|CANARA\s+BANK|UNION\s+BANK|FEDERAL\s+BANK|IFSC)\b/i.test(text)) {
    return 'INR';
  }
  if (/\bUSD\b|\$\s*\d/.test(text)) return 'USD';
  if (/\bEUR\b|€\s*\d/.test(text)) return 'EUR';
  if (/\bGBP\b|£\s*\d/.test(text)) return 'GBP';
  return null;
}

function extractSummaryBalances(lines: PositionedLine[]): {
  openingBalance: string | null;
  closingBalance: string | null;
  broughtForwardBalance: string | null;
} {
  let openingBalance: string | null = null;
  let closingBalance: string | null = null;
  let broughtForwardBalance: string | null = null;

  for (const line of lines) {
    const isOpening = SUMMARY_LABEL_OPENING_RE.test(line.text);
    const isClosing = SUMMARY_LABEL_CLOSING_RE.test(line.text);
    const isBf = SUMMARY_LABEL_BF_RE.test(line.text);
    if (!isOpening && !isClosing && !isBf) continue;
    // Find the last monetary token on the line.
    const tokens = [...line.text.matchAll(/[+-]?\s*(?:₹|INR|Rs\.?)?\s*\d{1,3}(?:,\d{2,3})*\.\d{2}\s*(?:DR|CR)?|\b\d+\.\d{2}\s*(?:DR|CR)?/gi)];
    const last = tokens.at(-1)?.[0];
    if (!last) continue;
    const parsed = parseMoneyToken(last);
    if (!parsed) continue;
    if (isBf && broughtForwardBalance === null) broughtForwardBalance = parsed.decimal;
    else if (isOpening && openingBalance === null) openingBalance = parsed.decimal;
    if (isClosing && closingBalance === null) closingBalance = parsed.decimal;
  }
  return { openingBalance, closingBalance, broughtForwardBalance };
}

function assignColumn(item: TextItemBox, columnMap: DetectedColumnMap): ColumnSpec | null {
  const center = item.x + item.width / 2;
  for (const col of columnMap.columns) {
    if (center >= col.xStart && center < col.xEnd) return col;
  }
  return columnMap.columns[columnMap.columns.length - 1] ?? null;
}

function checkRunningBalanceMath(
  rows: Tier1Row[],
  openingBalance: string | null,
): { ok: boolean; checkedPairs: number; mismatchDetail: string | null } {
  const numericRows = rows.map((r) => ({
    amt: decimalToMinorUnits(r[2]),
    bal: decimalToMinorUnits(r[3]),
  }));

  // First try ascending order (oldest first): prevBal + amt == currBal
  let ascChecked = 0;
  let ascMismatch: string | null = null;
  let prevBal = decimalToMinorUnits(openingBalance);
  for (let i = 0; i < numericRows.length; i++) {
    const { amt, bal } = numericRows[i];
    if (prevBal !== null && amt !== null && bal !== null) {
      ascChecked++;
      const diff = prevBal + amt - bal;
      if (diff < BigInt(-2) || diff > BigInt(2)) {
        ascMismatch ??= `Row ${i + 1}: expected ${Number(prevBal + amt) / 100}, read ${Number(bal) / 100}`;
      }
    }
    if (bal !== null) prevBal = bal;
  }

  if (ascChecked > 0 && ascMismatch === null) {
    return { ok: true, checkedPairs: ascChecked, mismatchDetail: null };
  }

  // Try descending order (newest first): currBal + prevAmt == prevBal
  let descChecked = 0;
  let descMismatch: string | null = null;
  for (let i = 1; i < numericRows.length; i++) {
    const newer = numericRows[i - 1];
    const older = numericRows[i];
    if (older.bal !== null && newer.amt !== null && newer.bal !== null) {
      descChecked++;
      const diff = older.bal + newer.amt - newer.bal;
      if (diff < BigInt(-2) || diff > BigInt(2)) {
        descMismatch ??= `Row ${i + 1}: expected ${Number(older.bal + newer.amt) / 100}, read ${Number(newer.bal) / 100}`;
      }
    }
  }

  if (descChecked > 0 && descMismatch === null) {
    return { ok: true, checkedPairs: descChecked, mismatchDetail: null };
  }

  const totalChecked = Math.max(ascChecked, descChecked);
  if (totalChecked === 0) {
    return { ok: true, checkedPairs: 0, mismatchDetail: null };
  }
  return {
    ok: false,
    checkedPairs: totalChecked,
    mismatchDetail: ascMismatch ?? descMismatch,
  };
}

/**
 * Pure deterministic parser for a single page's positioned PDF text items.
 * Never throws; flags any ambiguous, empty, or failing page for Tier 2 AI/OCR.
 */
export function parseTier1PdfPage(params: {
  pageNumber: number;
  pdfPageNumber: number;
  pageCount: number;
  items: TextItemBox[];
  priorColumnMap?: DetectedColumnMap | null;
  priorOpeningBalance?: string | null;
  priorCurrency?: string | null;
}): Tier1PageResult {
  const {
    pageNumber,
    pdfPageNumber,
    pageCount,
    items,
    priorColumnMap = null,
    priorOpeningBalance = null,
    priorCurrency = null,
  } = params;

  const lines = groupItemsIntoLines(items);
  const rawText = lines.map((l) => l.text).join('\n').slice(0, 8000);
  const sanity = assessPdfPageTextSanity(rawText);

  if (!sanity.sane) {
    return {
      pageNumber,
      pdfPageNumber,
      pageCount,
      rawText: '',
      saneText: false,
      tier2Required: true,
      reason: `text_sanity_${sanity.reason}` as Tier1PageReason,
      balanceCheckedPairs: 0,
      balanceMismatchDetail: null,
      statementHeader: '',
      columnMap: priorColumnMap,
      extracted: null,
    };
  }

  const detected = detectColumnHeader(lines);
  const columnMap = detected?.columnMap ?? priorColumnMap;
  const headerLineIdx = detected ? detected.lineIndex : -1;
  const headerTopLineIdx = detected ? detected.topLineIndex : -1;

  const statementHeader =
    pageNumber === 1
      ? lines
          .slice(0, headerTopLineIdx > 0 ? headerTopLineIdx : Math.min(lines.length, 12))
          .map((l) => l.text)
          .join('\n')
          .slice(0, 800)
      : '';

  if (!columnMap) {
    return {
      pageNumber,
      pdfPageNumber,
      pageCount,
      rawText,
      saneText: true,
      tier2Required: true,
      reason: 'no_column_layout',
      balanceCheckedPairs: 0,
      balanceMismatchDetail: null,
      statementHeader,
      columnMap: null,
      extracted: null,
    };
  }

  const balances = extractSummaryBalances(lines);
  const currency = extractCurrencyHint(rawText) ?? priorCurrency ?? null;
  const bodyStart = headerLineIdx >= 0 ? headerLineIdx + 1 : 0;

  type WorkingRow = {
    date: string | null;
    narrationParts: string[];
    debit: string | null;
    credit: string | null;
    amount: string | null;
    drcr: 'dr' | 'cr' | null;
    balance: string | null;
  };

  const workingRows: WorkingRow[] = [];
  let stopReached = false;

  for (let i = bodyStart; i < lines.length; i++) {
    const line = lines[i];
    if (!line.text) continue;

    // Stop or skip clear summary/footer/repeated header rows.
    if (STOP_LINE_RE.test(line.text)) {
      if (/^(?:statement\s+summary|account\s+summary|end\s+of\s+statement|grand\s+total)/i.test(line.text)) {
        stopReached = true;
      }
      continue;
    }
    if (stopReached) continue;

    // Skip repeated 1-line or 2-line header lines on continuation pages.
    const repeatedHeader = detectColumnHeader(lines.slice(i, i + 2));
    if (repeatedHeader && repeatedHeader.topLineIndex === 0) {
      i += repeatedHeader.lineIndex;
      continue;
    }

    // Bucket items on this line into column roles.
    const buckets: Record<ColumnRole, string[]> = {
      date: [],
      value_date: [],
      narration: [],
      ref: [],
      debit: [],
      credit: [],
      amount: [],
      drcr: [],
      balance: [],
    };
    for (const item of line.items) {
      const col = assignColumn(item, columnMap);
      if (!col) continue;
      if (col.role === 'value_date' && !parseIndianStatementDate(item.str)) {
        buckets.narration.push(item.str);
      } else {
        buckets[col.role].push(item.str);
      }
    }

    const dateText = buckets.date.join(' ').trim();
    const parsedDate = dateText ? parseIndianStatementDate(dateText) : null;

    const debitParsed = buckets.debit.length ? parseMoneyToken(buckets.debit.join(' ')) : null;
    const creditParsed = buckets.credit.length ? parseMoneyToken(buckets.credit.join(' ')) : null;
    const amountParsed = buckets.amount.length ? parseMoneyToken(buckets.amount.join(' ')) : null;
    const balanceParsed = buckets.balance.length ? parseMoneyToken(buckets.balance.join(' ')) : null;
    const drcrText = buckets.drcr.join(' ').trim().toLowerCase();
    const drcrMarker: 'dr' | 'cr' | null =
      drcrText === 'dr' || drcrText === 'debit' ? 'dr' :
      drcrText === 'cr' || drcrText === 'credit' ? 'cr' : null;

    const hasMoney = Boolean(debitParsed || creditParsed || amountParsed);

    if (parsedDate) {
      const row: WorkingRow = {
        date: parsedDate,
        narrationParts: buckets.narration.length ? [buckets.narration.join(' ').trim()] : [],
        debit: debitParsed?.decimal ?? null,
        credit: creditParsed?.decimal ?? null,
        amount: amountParsed?.decimal ?? null,
        drcr: drcrMarker ?? amountParsed?.explicitMarker ?? null,
        balance: balanceParsed?.decimal ?? null,
      };
      workingRows.push(row);
      continue;
    }

    // Wrapped continuation line attached to the previous transaction row.
    const prev = workingRows[workingRows.length - 1];
    if (prev) {
      const extraNarration = buckets.narration.join(' ').trim();
      if (extraNarration) prev.narrationParts.push(extraNarration);
      // Sometimes amount/balance land on the second line of a two-line row.
      if (!prev.debit && debitParsed) prev.debit = debitParsed.decimal;
      if (!prev.credit && creditParsed) prev.credit = creditParsed.decimal;
      if (!prev.amount && amountParsed) prev.amount = amountParsed.decimal;
      if (!prev.drcr && (drcrMarker || amountParsed?.explicitMarker)) {
        prev.drcr = drcrMarker ?? amountParsed?.explicitMarker ?? null;
      }
      if (!prev.balance && balanceParsed) prev.balance = balanceParsed.decimal;
      // If a non-date line unexpectedly has fresh money AND the previous row already had money,
      // that's ambiguous (could be an unparsed date format) -> defer page to Tier 2.
      if (hasMoney && (prev.debit !== null || prev.credit !== null || prev.amount !== null) &&
          !(prev.narrationParts.length > 0 && !prev.balance && balanceParsed)) {
        return {
          pageNumber,
          pdfPageNumber,
          pageCount,
          rawText,
          saneText: true,
          tier2Required: true,
          reason: 'invalid_row_date',
          balanceCheckedPairs: 0,
          balanceMismatchDetail: `Line ${i + 1} has monetary values without a recognized date`,
          statementHeader,
          columnMap,
          extracted: null,
        };
      }
    }
  }

  if (!workingRows.length) {
    return {
      pageNumber,
      pdfPageNumber,
      pageCount,
      rawText,
      saneText: true,
      tier2Required: true,
      reason: 'no_rows_parsed',
      balanceCheckedPairs: 0,
      balanceMismatchDetail: null,
      statementHeader,
      columnMap,
      extracted: null,
    };
  }

  const normalizedRows: Tier1Row[] = [];
  for (const row of workingRows) {
    if (!row.date) {
      return {
        pageNumber,
        pdfPageNumber,
        pageCount,
        rawText,
        saneText: true,
        tier2Required: true,
        reason: 'invalid_row_date',
        balanceCheckedPairs: 0,
        balanceMismatchDetail: null,
        statementHeader,
        columnMap,
        extracted: null,
      };
    }

    let signed: string | null = null;
    if (row.debit !== null && row.credit !== null) {
      // Both columns populated on a single row is ambiguous -> Tier 2.
      return {
        pageNumber,
        pdfPageNumber,
        pageCount,
        rawText,
        saneText: true,
        tier2Required: true,
        reason: 'invalid_row_amount',
        balanceCheckedPairs: 0,
        balanceMismatchDetail: 'Both debit and credit columns populated on one row',
        statementHeader,
        columnMap,
        extracted: null,
      };
    } else if (row.debit !== null) {
      signed = `-${row.debit.replace(/^-/, '')}`;
    } else if (row.credit !== null) {
      signed = row.credit.replace(/^-/, '');
    } else if (row.amount !== null) {
      const abs = row.amount.replace(/^-/, '');
      if (row.drcr === 'dr') signed = `-${abs}`;
      else if (row.drcr === 'cr') signed = abs;
      else signed = row.amount;
    }

    if (!signed || !/^-?\d+(?:\.\d{1,4})?$/.test(signed)) {
      return {
        pageNumber,
        pdfPageNumber,
        pageCount,
        rawText,
        saneText: true,
        tier2Required: true,
        reason: 'invalid_row_amount',
        balanceCheckedPairs: 0,
        balanceMismatchDetail: null,
        statementHeader,
        columnMap,
        extracted: null,
      };
    }

    const narration = row.narrationParts.join(' ').replace(/\s+/g, ' ').trim();
    normalizedRows.push([row.date, narration || null, signed, row.balance]);
  }

  const math = checkRunningBalanceMath(
    normalizedRows,
    balances.openingBalance ?? balances.broughtForwardBalance ?? priorOpeningBalance ?? null,
  );

  if (!math.ok) {
    return {
      pageNumber,
      pdfPageNumber,
      pageCount,
      rawText,
      saneText: true,
      tier2Required: true,
      reason: 'balance_mismatch',
      balanceCheckedPairs: math.checkedPairs,
      balanceMismatchDetail: math.mismatchDetail,
      statementHeader,
      columnMap,
      extracted: null,
    };
  }

  const extracted: Tier1ExtractedPage = {
    rows: normalizedRows,
    currency,
    openingBalance: balances.openingBalance,
    closingBalance: balances.closingBalance,
    ...(balances.broughtForwardBalance !== null ? { broughtForwardBalance: balances.broughtForwardBalance } : {}),
    ...(columnMap.headers.length >= 3 ? { columnLayout: columnMap.headers } : {}),
    coverage: 'transactions',
    extractionTier: 'tier1_native',
  };

  return {
    pageNumber,
    pdfPageNumber,
    pageCount,
    rawText,
    saneText: true,
    tier2Required: false,
    reason: 'ok',
    balanceCheckedPairs: math.checkedPairs,
    balanceMismatchDetail: null,
    statementHeader,
    columnMap,
    extracted,
  };
}

/**
 * Extracts text items with x/y coordinates using `unpdf` (zero native deps, serverless PDF.js)
 * and attempts deterministic Tier 1 parsing per page.
 * Throws PasswordException if the PDF requires or rejects a password.
 * Returns null if `unpdf` fails unexpectedly so callers fall back safely to Tier 2.
 */
export async function extractPdfPagesWithUnpdf(params: {
  bytes: Buffer;
  maxPages: number;
  password?: string;
  pageRange?: { start: number; end: number } | null;
  onlyPages?: ReadonlySet<number> | null;
  priorColumnMap?: DetectedColumnMap | null;
  priorOpeningBalance?: string | null;
  priorCurrency?: string | null;
}): Promise<{ pageCount: number; pages: Map<number, Tier1PageResult>; page1Header: string; columnMap: DetectedColumnMap | null } | null> {
  const { bytes, maxPages, password, pageRange, onlyPages } = params;
  let pdf: Awaited<ReturnType<typeof import('unpdf').getDocumentProxy>> | null = null;
  try {
    const { getDocumentProxy } = await import('unpdf');
    pdf = await getDocumentProxy(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), {
      ...(password ? { password } : {}),
      enableXfa: false,
      useSystemFonts: false,
      stopAtErrors: false,
    });
  } catch (err: any) {
    if (err?.name === 'PasswordException' || /password/i.test(String(err?.message ?? ''))) {
      const normalized = new Error(String(err?.message || 'PasswordException'));
      normalized.name = 'PasswordException';
      (normalized as any).code = err?.code === 2 || /incorrect|wrong/i.test(String(err?.message ?? '')) ? 2 : 1;
      throw normalized;
    }
    console.warn('tier1_unpdf_open_failed', { message: err instanceof Error ? err.message : String(err) });
    return null;
  }

  try {
    const startPage = pageRange && Number.isSafeInteger(pageRange.start) && pageRange.start >= 1 ? pageRange.start : 1;
    const endPage = pageRange && Number.isSafeInteger(pageRange.end) && pageRange.end >= startPage
      ? Math.min(pageRange.end, pdf.numPages)
      : pdf.numPages;
    if (startPage > pdf.numPages || endPage < startPage) return null;
    const selectedPageCount = endPage - startPage + 1;
    if (selectedPageCount > maxPages) return null;

    const pages = new Map<number, Tier1PageResult>();
    let activeColumnMap: DetectedColumnMap | null = params.priorColumnMap ?? null;
    let activeOpeningBalance: string | null = params.priorOpeningBalance ?? null;
    let activeCurrency: string | null = params.priorCurrency ?? null;
    let page1Header = '';

    for (let idx = 0; idx < selectedPageCount; idx++) {
      const pdfPageNumber = startPage + idx;
      const logicalPageNumber = idx + 1;
      // Always inspect page 1 when we don't yet have a column map/header.
      const needForHeader = logicalPageNumber === 1 && !activeColumnMap;
      if (onlyPages && !onlyPages.has(logicalPageNumber) && !needForHeader) continue;

      const page = await pdf.getPage(pdfPageNumber);
      try {
        const content = await page.getTextContent();
        const items: TextItemBox[] = [];
        for (const rawItem of content.items) {
          if (!rawItem || !('str' in rawItem) || !Array.isArray(rawItem.transform)) continue;
          items.push({
            str: rawItem.str,
            x: Number(rawItem.transform[4] ?? 0),
            y: Number(rawItem.transform[5] ?? 0),
            width: Number(rawItem.width ?? 0),
            height: Number(rawItem.height ?? 0),
          });
        }
        const parsed = parseTier1PdfPage({
          pageNumber: logicalPageNumber,
          pdfPageNumber,
          pageCount: selectedPageCount,
          items,
          priorColumnMap: activeColumnMap,
          priorOpeningBalance: activeOpeningBalance,
          priorCurrency: activeCurrency,
        });
        if (logicalPageNumber === 1 && parsed.statementHeader) {
          page1Header = parsed.statementHeader;
        }
        if (parsed.columnMap) activeColumnMap = parsed.columnMap;
        if (parsed.extracted?.currency) activeCurrency = parsed.extracted.currency;
        if (parsed.extracted?.rows.length) {
          let lastBal: Tier1Row | undefined;
          for (let i = parsed.extracted.rows.length - 1; i >= 0; i--) {
            if (parsed.extracted.rows[i][3] !== null) {
              lastBal = parsed.extracted.rows[i];
              break;
            }
          }
          activeOpeningBalance = lastBal?.[3] ?? parsed.extracted?.closingBalance ?? null;
        } else if (parsed.extracted?.closingBalance) {
          activeOpeningBalance = parsed.extracted.closingBalance;
        } else {
          // Do not carry a stale opening balance across a page that fell back to Tier 2.
          activeOpeningBalance = null;
        }
        if (!onlyPages || onlyPages.has(logicalPageNumber)) {
          pages.set(logicalPageNumber, parsed);
        }
      } catch (pageErr) {
        console.warn('tier1_unpdf_page_failed', {
          page: logicalPageNumber,
          message: pageErr instanceof Error ? pageErr.message : String(pageErr),
        });
        if (!onlyPages || onlyPages.has(logicalPageNumber)) {
          pages.set(logicalPageNumber, {
            pageNumber: logicalPageNumber,
            pdfPageNumber,
            pageCount: selectedPageCount,
            rawText: '',
            saneText: false,
            tier2Required: true,
            reason: 'unpdf_error',
            balanceCheckedPairs: 0,
            balanceMismatchDetail: null,
            statementHeader: '',
            columnMap: activeColumnMap,
            extracted: null,
          });
        }
      } finally {
        page.cleanup?.();
      }
    }

    return { pageCount: selectedPageCount, pages, page1Header, columnMap: activeColumnMap };
  } finally {
    await (pdf as { destroy?: () => Promise<void> } | null)?.destroy?.().catch(() => undefined);
  }
}
