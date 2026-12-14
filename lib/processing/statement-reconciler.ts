import {
  extractPeriodHeaderRange,
  parseScaledAmount,
  resolveMissingYearFromPeriod,
  stitchContinuationRows,
  type ReconcilableRow,
} from './ledger-reconciliation.ts';
import {
  extractDistinctBankReference,
  scrubCrossRowNarrationBleed,
} from '../universal-narration-parser.ts';

export type ReconcilerStats = {
  inputCount: number;
  outputCount: number;
  duplicatesRemoved: number;
  bleedScrubbedCount: number;
  order: 'asc' | 'desc' | 'unknown';
  reconciled: boolean;
};

type IndexedRow<T extends ReconcilableRow> = {
  origIndex: number;
  row: T;
  date: string;
  dir: 'debit' | 'credit' | null;
  amt: bigint | null;
  signed: bigint | null;
  bal: bigint | null;
  ref: string | null;
  stem: string;
  page: number;
  score: number;
};

function cleanNarrationText(row: ReconcilableRow): string {
  return String(row.description ?? row.merchant_raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function narrationStem(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b\d{6,}\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function narrationQualityScore(row: ReconcilableRow, text: string): number {
  let score = 0;
  if (text.length > 0) score += Math.min(text.length, 200);
  const words = text.split(/\s+/).filter(Boolean).length;
  score += Math.min(words * 4, 60);
  if (row.running_balance !== null && row.running_balance !== undefined && String(row.running_balance).trim() !== '') {
    score += 20;
  }
  if (extractDistinctBankReference(text, row.bank_reference as string | null)) {
    score += 15;
  }
  if (/[?]{2,}|\.{3}$/.test(text)) {
    score -= 25;
  }
  return score;
}

function parseDirection(row: ReconcilableRow): 'debit' | 'credit' | null {
  const dir = String(row.direction ?? '').trim().toLowerCase();
  if (dir === 'debit' || dir === 'dr' || dir === 'd') return 'debit';
  if (dir === 'credit' || dir === 'cr' || dir === 'c') return 'credit';
  return null;
}

function normalizeCrDrAmountString(
  rawAmount: number | string | null | undefined,
  existingDirection: 'debit' | 'credit' | null,
): { amount: number | string | null | undefined; direction: 'debit' | 'credit' | null; hadExplicitMarker: boolean } {
  if (rawAmount === null || rawAmount === undefined || rawAmount === '') {
    return { amount: rawAmount, direction: existingDirection, hadExplicitMarker: false };
  }
  const s = String(rawAmount).trim();
  const trailing = /^(?:([+-]?[\d,]+(?:\.\d+)?))\s*\(?\s*(CR|DR)\.?\s*\)?$/i.exec(s);
  const leading = /^\(?\s*(CR|DR)\.?\s*\)?\s*([+-]?[\d,]+(?:\.\d+)?)$/i.exec(s);
  const match = trailing ?? leading;
  if (match) {
    const marker = (trailing ? trailing[2] : leading![1]).toUpperCase();
    const numeric = (trailing ? trailing[1] : leading![2]).replace(/,/g, '').replace(/^[+-]/, '');
    return {
      amount: numeric,
      direction: marker === 'CR' ? 'credit' : 'debit',
      hadExplicitMarker: true,
    };
  }
  if (/^-[\d,]+(?:\.\d+)?$/.test(s)) {
    return {
      amount: s.slice(1).replace(/,/g, ''),
      direction: existingDirection ?? 'debit',
      hadExplicitMarker: false,
    };
  }
  return { amount: rawAmount, direction: existingDirection, hadExplicitMarker: false };
}

function parseRunningBalanceScaled(value: number | string | null | undefined): bigint | null {
  if (value === null || value === undefined || value === '') return null;
  const s = String(value).trim();
  const trailing = /^(?:([+-]?[\d,]+(?:\.\d+)?))\s*\(?\s*(CR|DR)\.?\s*\)?$/i.exec(s);
  if (trailing) {
    const base = parseScaledAmount(trailing[1]);
    if (base === null) return null;
    const abs = base < BigInt(0) ? -base : base;
    return trailing[2].toUpperCase() === 'DR' ? -abs : abs;
  }
  return parseScaledAmount(value);
}

function detectChronologicalOrder<T extends ReconcilableRow>(
  items: IndexedRow<T>[],
  openingScaled: bigint | null = null,
): 'asc' | 'desc' | 'unknown' {
  let ascHits = 0;
  let descHits = 0;
  let prevIdx = -1;

  for (let i = 0; i < items.length; i++) {
    const cur = items[i];
    if (cur.bal === null || cur.signed === null) continue;
    if (prevIdx >= 0 && i === prevIdx + 1) {
      const prev = items[prevIdx];
      if (prev.bal !== null && prev.signed !== null) {
        // Ascending: prev_balance + credit - debit == current_balance
        if (prev.bal + cur.signed === cur.bal) ascHits++;
        // Descending: current row is older, so cur_balance + prev_signed == prev_balance
        if (cur.bal + prev.signed === prev.bal) descHits++;
      }
    }
    prevIdx = i;
  }

  // Opening balance tie-breaker when rows share the same date or consecutive math is sparse
  if (openingScaled !== null && items.length >= 2) {
    const first = items[0];
    const last = items[items.length - 1];
    if (first.bal !== null && first.signed !== null && openingScaled + first.signed === first.bal) {
      ascHits++;
    }
    if (last.bal !== null && last.signed !== null && openingScaled + last.signed === last.bal) {
      descHits++;
    }
  }

  if (descHits > ascHits && descHits >= 1) return 'desc';
  if (ascHits >= descHits && ascHits >= 1) return 'asc';

  // Fallback on date monotonicity across endpoints when strict inequality exists
  const dated = items.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date));
  if (dated.length >= 2) {
    if (dated[0].date > dated[dated.length - 1].date) return 'desc';
    if (dated[0].date <= dated[dated.length - 1].date) return 'asc';
  }
  return 'unknown';
}

function coreKey(item: IndexedRow<any>): string | null {
  if (!item.date || !item.dir || item.amt === null) return null;
  return `${item.date}|${item.dir}|${item.amt.toString()}`;
}

function refKey(item: IndexedRow<any>): string | null {
  if (!item.ref || !item.date || !item.dir || item.amt === null) return null;
  return `${item.date}|${item.dir}|${item.amt.toString()}|${item.ref}`;
}

function mergeWinnerRow<T extends ReconcilableRow>(kept: IndexedRow<T>, duplicate: IndexedRow<T>): IndexedRow<T> {
  const keptHasBetterText = kept.score >= duplicate.score;
  const bestDesc = keptHasBetterText
    ? (kept.row.description ?? duplicate.row.description)
    : (duplicate.row.description ?? kept.row.description);
  const bestRaw = keptHasBetterText
    ? (kept.row.merchant_raw ?? duplicate.row.merchant_raw ?? bestDesc)
    : (duplicate.row.merchant_raw ?? kept.row.merchant_raw ?? bestDesc);

  const mergedRow: T = {
    ...kept.row,
    description: bestDesc,
    merchant_raw: bestRaw,
    running_balance: kept.row.running_balance ?? duplicate.row.running_balance ?? null,
    bank_reference: (kept.row.bank_reference as string | null) ?? (duplicate.row.bank_reference as string | null) ?? null,
  };

  return {
    ...kept,
    row: mergedRow,
    bal: kept.bal ?? duplicate.bal,
    ref: kept.ref ?? duplicate.ref,
    stem: keptHasBetterText ? kept.stem : duplicate.stem,
    score: Math.max(kept.score, duplicate.score),
  };
}

function areSimilarNarrations(a: IndexedRow<any>, b: IndexedRow<any>): boolean {
  if (!a.stem || !b.stem) return true;
  if (a.stem === b.stem) return true;
  if (a.stem.length >= 8 && b.stem.includes(a.stem)) return true;
  if (b.stem.length >= 8 && a.stem.includes(b.stem)) return true;

  // Token overlap ratio for slightly noisy duplicates (prefix match / minor OCR diff)
  const wordsA = a.stem.split(' ').filter((w) => w.length >= 3);
  const wordsB = b.stem.split(' ').filter((w) => w.length >= 3);
  if (wordsA.length === 0 || wordsB.length === 0) return a.stem === b.stem;
  const setB = new Set(wordsB);
  let overlap = 0;
  for (const w of wordsA) {
    if (setB.has(w)) overlap++;
  }
  const minLen = Math.min(wordsA.length, wordsB.length);
  return minLen >= 2 ? overlap / minLen >= 0.65 : overlap === 1;
}

const BALANCE_MARKER_RE =
  /^\s*(?:opening\s+balance|closing\s+balance|beginning\s+balance|ending\s+balance|starting\s+balance|final\s+balance|brought\s+forward|carried\s+forward|balance\s+(?:b\/f|c\/f|bf|cf|brought\s+forward|carried\s+forward)|(?:b\/f|c\/f)\s+balance)\b/i;

const SUMMARY_TABLE_RE =
  /^\s*(?:statement\s+summary|account\s+summary|term\s+deposit(?:\s+summary)?|fixed\s+deposit\s+summary|loan\s+summary|reward\s+(?:points?\s+)?summary|tds\s+summary|tax\s+summary|transaction\s+count(?:\s+summary)?|summary\s+of\s+(?:accounts?|transactions?|balances?)|total\s+(?:debits?|credits?|withdrawals?|deposits?|transactions?)|grand\s+total)\b/i;

const RECONCILIATION_TOLERANCE_SCALED = BigInt(100); // 0.01

export function isNonTransactionSummaryOrZeroRow(row: ReconcilableRow): boolean {
  const narration = String(row.description ?? row.merchant_raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();

  // 1) Narration is a balance brought/carried forward marker or summary table row
  if (narration && (BALANCE_MARKER_RE.test(narration) || SUMMARY_TABLE_RE.test(narration))) {
    return true;
  }

  // 2) Explicit zero-amount / non-monetary status or memo line (both debit == 0 and credit == 0)
  const rawDebit = (row as Record<string, unknown>).debit;
  const rawCredit = (row as Record<string, unknown>).credit;
  if (rawDebit !== undefined || rawCredit !== undefined) {
    const d = parseScaledAmount(rawDebit as number | string | null | undefined);
    const c = parseScaledAmount(rawCredit as number | string | null | undefined);
    const a = parseScaledAmount(row.amount);
    if ((d === null || d === BigInt(0)) && (c === null || c === BigInt(0)) && (a === null || a === BigInt(0))) {
      if (d === BigInt(0) || c === BigInt(0) || a === BigInt(0)) {
        return true;
      }
    }
  }
  if (row.amount !== null && row.amount !== undefined && String(row.amount).trim() !== '') {
    const amtScaled = parseScaledAmount(row.amount);
    if (amtScaled === BigInt(0)) {
      return true;
    }
  }

  // 3) Lacks a valid transaction date AND has no standalone debit/credit movement
  const rawDate = String(row.transaction_date ?? '').trim();
  const hasValidDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate);
  const amtScaled = parseScaledAmount(row.amount);
  const dir = parseDirection(row);
  const hasStandaloneMovement = amtScaled !== null && amtScaled > BigInt(0) && dir !== null;
  if (!hasValidDate && !hasStandaloneMovement) {
    return true;
  }

  return false;
}

export function reconcileStatementDeduplication<T extends ReconcilableRow>(params: {
  rows: T[];
  headerText?: string | null;
  openingBalance?: number | string | null;
  closingBalance?: number | string | null;
  reportedCredits?: number | string | null;
  reportedDebits?: number | string | null;
}): {
  rows: T[];
  stats: ReconcilerStats;
} {
  const inputCount = params.rows.length;
  if (inputCount === 0) {
    return {
      rows: [],
      stats: {
        inputCount: 0,
        outputCount: 0,
        duplicatesRemoved: 0,
        bleedScrubbedCount: 0,
        order: 'unknown',
        reconciled: false,
      },
    };
  }

  // Step 1: Prioritize Txn Date over Value Date, normalize CR/DR card notations, resolve missing year & stitch wrapped lines
  const periodRange = extractPeriodHeaderRange(params.headerText);
  const pickNonEmptyDate = (val: unknown): string | null => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed ? trimmed : null;
  };
  const yearNormalized = params.rows.map((r) => {
    const txnDate =
      pickNonEmptyDate((r as any).txn_date) ??
      pickNonEmptyDate(r.transaction_date) ??
      pickNonEmptyDate((r as any).posting_date) ??
      pickNonEmptyDate((r as any).date) ??
      pickNonEmptyDate(r.value_date);
    const resolvedDate = txnDate ? resolveMissingYearFromPeriod(txnDate, periodRange) ?? txnDate : r.transaction_date;
    const normAmt = normalizeCrDrAmountString(r.amount, parseDirection(r));
    return {
      ...r,
      ...(resolvedDate ? { transaction_date: resolvedDate } : {}),
      ...(normAmt.hadExplicitMarker || (normAmt.direction !== null && r.direction !== normAmt.direction)
        ? { amount: normAmt.amount, direction: normAmt.direction }
        : {}),
    };
  });

  const stitched = stitchContinuationRows(yearNormalized);
  const scrubbedPass1 = scrubCrossRowNarrationBleed(stitched);
  const filteredPass1 = scrubbedPass1.filter((row) => !isNonTransactionSummaryOrZeroRow(row));
  let bleedScrubbedCount = 0;
  for (let i = 0; i < stitched.length; i++) {
    if (cleanNarrationText(stitched[i]) !== cleanNarrationText(scrubbedPass1[i])) {
      bleedScrubbedCount++;
    }
  }

  // Step 2: Index every row in O(N)
  const indexed: IndexedRow<T>[] = filteredPass1.map((row, origIndex) => {
    const text = cleanNarrationText(row);
    const dir = parseDirection(row);
    const amt = parseScaledAmount(row.amount);
    const signed = amt !== null && amt > BigInt(0) && dir ? (dir === 'credit' ? amt : -amt) : null;
    const bal = parseRunningBalanceScaled(row.running_balance);
    const ref = extractDistinctBankReference(text, row.bank_reference as string | null);
    const stem = narrationStem(text);
    const page = Number(row.page ?? row.page_number ?? 1);
    return {
      origIndex,
      row,
      date: String(row.transaction_date ?? '').trim(),
      dir,
      amt,
      signed,
      bal,
      ref,
      stem,
      page,
      score: narrationQualityScore(row, text),
    };
  });

  const openingScaled = parseRunningBalanceScaled(params.openingBalance);
  const closingScaled = parseRunningBalanceScaled(params.closingBalance);
  const reportedCreditsScaled = parseScaledAmount(params.reportedCredits);
  const reportedDebitsScaled = parseScaledAmount(params.reportedDebits);

  const order = detectChronologicalOrder(indexed, openingScaled);
  const chrono = order === 'desc' ? [...indexed].reverse() : indexed;

  // Quick check: if summary math exists AND raw stitched input already reconciles with 0 balance breaks,
  // check if any same-ref duplicates exist; otherwise run full O(N) deduplication pass.
  const computeNet = (list: IndexedRow<T>[]) => {
    let credits = BigInt(0);
    let debits = BigInt(0);
    for (const item of list) {
      if (item.amt !== null && item.amt > BigInt(0)) {
        if (item.dir === 'credit') credits += item.amt;
        else if (item.dir === 'debit') debits += item.amt;
      }
    }
    return { credits, debits, net: credits - debits };
  };

  const countBalanceBreaks = (list: IndexedRow<T>[]) => {
    let prevBal = openingScaled;
    let breaks = 0;
    for (const item of list) {
      if (prevBal !== null && item.bal !== null && item.signed !== null) {
        if (prevBal + item.signed !== item.bal) breaks++;
      }
      if (item.bal !== null) {
        prevBal = item.bal;
      } else if (prevBal !== null && item.signed !== null) {
        prevBal = prevBal + item.signed;
      }
    }
    return breaks;
  };

  // Step 3: O(N) Balance-Chain & Fingerprint Deduplication Walk
  const keptChrono: IndexedRow<T>[] = [];
  const seenByCore = new Map<string, number[]>(); // coreKey -> indices into keptChrono
  const seenByRef = new Map<string, number>(); // refKey -> index into keptChrono

  let runningBal: bigint | null = openingScaled;
  // Seed initial balance from the first row if statement opening balance isn't printed
  if (runningBal === null && chrono.length > 0 && chrono[0].bal !== null && chrono[0].signed !== null) {
    runningBal = chrono[0].bal - chrono[0].signed;
  }
  const rawSummaryDiffers =
    openingScaled !== null &&
    closingScaled !== null &&
    computeNet(chrono).net !== closingScaled - openingScaled;

  for (let i = 0; i < chrono.length; i++) {
    const cur = chrono[i];
    const rKey = refKey(cur);
    const cKey = coreKey(cur);

    let duplicateOfKeptIdx: number | null = null;

    // Signal A: Exact Bank Reference / UTR match for same (date, direction, amount)
    if (rKey && seenByRef.has(rKey)) {
      const prevIdx = seenByRef.get(rKey)!;
      const prev = keptChrono[prevIdx];
      // Verify it isn't actually needed to bridge an advancing balance step
      const advancesRunningBalance =
        runningBal !== null &&
        cur.bal !== null &&
        cur.signed !== null &&
        runningBal + cur.signed === cur.bal &&
        prev.bal !== cur.bal;
      if (!advancesRunningBalance) {
        duplicateOfKeptIdx = prevIdx;
      }
    }

    // Signal B: Same (date, direction, amount) matching running-balance repeat or adjacent/page-chunk repeat
    if (duplicateOfKeptIdx === null && cKey && seenByCore.has(cKey)) {
      const bucket = seenByCore.get(cKey)!;
      // Bounded O(1) scan of most recent matching candidates with identical (date, dir, amt)
      for (let bi = bucket.length - 1; bi >= Math.max(0, bucket.length - 4); bi--) {
        const prevIdx = bucket[bi];
        const prev = keptChrono[prevIdx];

        // Two rows with explicitly DIFFERENT non-empty bank references are distinct physical transactions!
        if (cur.ref && prev.ref && cur.ref !== prev.ref) continue;

        // If both rows carry running balances:
        if (cur.bal !== null && prev.bal !== null) {
          // If accepting `cur` cleanly advances the running balance chain to a new balance, it is a genuine distinct row.
          if (runningBal !== null && cur.signed !== null && runningBal + cur.signed === cur.bal && cur.bal !== runningBal) {
            continue;
          }
          // Distinct non-breaking running balances -> genuine same-day duplicate transactions.
          if (cur.bal !== prev.bal) {
            continue;
          }

          // cur.bal === prev.bal: duplicate when chain stays flat at runningBal or breaks chain if kept.
          if (runningBal !== null && cur.signed !== null && cur.bal === runningBal && runningBal + cur.signed !== cur.bal) {
            duplicateOfKeptIdx = prevIdx;
            break;
          }
          if (runningBal === null && areSimilarNarrations(cur, prev) && (i - prevIdx <= 250 || cur.page !== prev.page)) {
            duplicateOfKeptIdx = prevIdx;
            break;
          }
        } else {
          // One or both lack running balances: collapse on cross-page repeat (e.g. overlapping chunk/page boundary)
          // or when endpoint totals prove duplicates exist without breaking summary math.
          const isCrossPageRepeat = cur.page !== prev.page;
          if ((isCrossPageRepeat || rawSummaryDiffers) && areSimilarNarrations(cur, prev)) {
            const nextRow = i + 1 < chrono.length ? chrono[i + 1] : null;
            const nextMatchesWithoutCur =
              runningBal !== null &&
              nextRow !== null &&
              nextRow.bal !== null &&
              nextRow.signed !== null &&
              runningBal + nextRow.signed === nextRow.bal;
            if (nextMatchesWithoutCur || isCrossPageRepeat || rawSummaryDiffers) {
              duplicateOfKeptIdx = prevIdx;
              break;
            }
          }
        }
      }
    }

    if (duplicateOfKeptIdx !== null) {
      keptChrono[duplicateOfKeptIdx] = mergeWinnerRow(keptChrono[duplicateOfKeptIdx], cur);
      continue;
    }

    const newIdx = keptChrono.length;
    keptChrono.push(cur);
    if (rKey) seenByRef.set(rKey, newIdx);
    if (cKey) {
      const list = seenByCore.get(cKey);
      if (list) list.push(newIdx);
      else seenByCore.set(cKey, [newIdx]);
    }

    if (cur.bal !== null) {
      runningBal = cur.bal;
    } else if (runningBal !== null && cur.signed !== null) {
      runningBal = runningBal + cur.signed;
    }
  }

  // Step 4: Global Balance Guard (safety check when opening/closing endpoints exist)
  // Never drop genuine same-day duplicate transactions if the raw input already reconciles cleanly!
  let selectedChrono = keptChrono;
  if (openingScaled !== null && closingScaled !== null) {
    const targetNet = closingScaled - openingScaled;
    const rawTotals = computeNet(chrono);
    const dedupTotals = computeNet(keptChrono);

    const rawMatchesSummary =
      rawTotals.net === targetNet &&
      (reportedCreditsScaled === null || rawTotals.credits === reportedCreditsScaled) &&
      (reportedDebitsScaled === null || rawTotals.debits === reportedDebitsScaled);
    const dedupMatchesSummary =
      dedupTotals.net === targetNet &&
      (reportedCreditsScaled === null || dedupTotals.credits === reportedCreditsScaled) &&
      (reportedDebitsScaled === null || dedupTotals.debits === reportedDebitsScaled);

    if (rawMatchesSummary && !dedupMatchesSummary && countBalanceBreaks(chrono) <= countBalanceBreaks(keptChrono)) {
      selectedChrono = chrono;
    }
  }

  // Restore source presentation order (if statement was originally desc)
  const restored = (order === 'desc' ? [...selectedChrono].reverse() : selectedChrono).map((item) => item.row);

  // Final bleed scrub pass over surviving adjacent neighbors
  const finalScrubbed = scrubCrossRowNarrationBleed(restored);
  for (let i = 0; i < restored.length; i++) {
    if (cleanNarrationText(restored[i]) !== cleanNarrationText(finalScrubbed[i])) {
      bleedScrubbedCount++;
    }
  }

  const finalRows = finalScrubbed.map((r, index) => ({
    ...r,
    statement_sequence: index + 1,
  }));

  // Verify final math reconciliation state
  const finalIndexed = order === 'desc' ? [...selectedChrono].reverse() : selectedChrono;
  const finalTotals = computeNet(finalIndexed);
  const netDelta =
    openingScaled !== null && closingScaled !== null
      ? openingScaled + finalTotals.net - closingScaled
      : null;
  const absNetDelta = netDelta !== null ? (netDelta < BigInt(0) ? -netDelta : netDelta) : null;
  const reconciled =
    absNetDelta !== null &&
    finalRows.length > 0 &&
    absNetDelta <= RECONCILIATION_TOLERANCE_SCALED &&
    countBalanceBreaks(selectedChrono) === 0;

  return {
    rows: finalRows,
    stats: {
      inputCount,
      outputCount: finalRows.length,
      duplicatesRemoved: Math.max(0, inputCount - finalRows.length),
      bleedScrubbedCount,
      order,
      reconciled,
    },
  };
}
