const GENERIC_PAYEE_WORDS = new Set([
  'payment', 'upi', 'transfer', 'unknown', 'merchant', 'store', 'shop',
  'internal', 'account', 'counterparty', 'other', 'bill', 'biller',
  'online', 'card', 'bank', 'imps', 'neft', 'rtgs', 'nach',
]);

const AGGREGATOR_ONLY_RE = /\b(?:vyapar|paytmqr|bharatp|bharatpe|mswipe|pinelab|pinelabs|indiaideas|billdesk|razorpay|cashfree|easebuzz|ibkpos|ccavenue|payu|decfin|pipopay|juspay)\b/i;
const UTR_12_RE = /\b(\d{12})\b/;
const POS_TRACE_RE = /^(?:REF\/)?POS[- ]?(?:VISA|MC|RUPAY)[/|: -]+(\d{6,16})/i;
const WEAK_PARTY_RE = /^(?:sec|upi counterparty|card merchant|internal account|upi reversal credited|upi credit adjustment|credit adjustment|adjustment|unknown|other|payment|n\/a|na)$/i;

function normalizePayeeKey(name) {
  const s = String(name ?? '')
    .toLowerCase()
    .replace(AGGREGATOR_ONLY_RE, ' ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s.length < 4) return '';
  if (GENERIC_PAYEE_WORDS.has(s)) return '';
  const tokens = s.split(' ');
  if (tokens.every((t) => GENERIC_PAYEE_WORDS.has(t))) return '';
  return s;
}

function chooseStrongerParty(a, b) {
  const sa = String(a ?? '').trim();
  const sb = String(b ?? '').trim();
  const aWeak = !sa || WEAK_PARTY_RE.test(sa);
  const bWeak = !sb || WEAK_PARTY_RE.test(sb);
  if (aWeak && !bWeak) return sb;
  if (bWeak && !aWeak) return sa;
  if (aWeak && bWeak) return sa || sb || null;
  // Prefer richer canonical name (longer without noise)
  return sb.length > sa.length ? sb : sa;
}

function extractPairKey(row) {
  const narr = String(row.rawNarration ?? row.narration ?? row.merchant_raw ?? '')
    .replace(/\b(\d{6})\s+(\d{6})\b/g, '$1$2');
  const cleanRef = String(row.bank_reference ?? '').replace(/\s+/g, '');
  const utr = /^\d{12}$/.test(cleanRef)
    ? cleanRef
    : UTR_12_RE.exec(narr)?.[1];
  if (utr) return `utr:${utr}`;
  const pos = POS_TRACE_RE.exec(narr);
  if (pos) return `pos:${pos[1]}`;
  return null;
}

function isReversalCredit(row) {
  if (row.direction !== 'credit') return false;
  const narr = String(row.rawNarration ?? row.narration ?? row.merchant_raw ?? '');
  return (
    row.category === 'Refunds & Reversals' ||
    /^UPI(?:AB|AR)?[/|:-]+(?:REV|REF)\b/i.test(narr) ||
    /^UPI(?:AB|AR)?[/|: -]+CREDIT\s+ADJUSTMENT\b/i.test(narr) ||
    /^REF\/POS[- ]?(?:VISA|MC|RUPAY)\b/i.test(narr) ||
    /-CANCELLED\b/i.test(narr) ||
    /\b(?:REV|REF|REVERSAL|REFUND)\b/i.test(narr)
  );
}

/**
 * Pure, side-effect-free reversal/refund pairer.
 * Matches credit reversals to original debits by 12-digit UTR or POS trace code,
 * classifies exact_reversal vs partial_refund (net_amount = dr - cr), and aligns
 * the stronger canonical counterparty name across both legs.
 */
export function pairStatementReversals(inputRows) {
  const rows = inputRows.map((r) => ({...r}));
  const debitsByKey = new Map();
  let reconciledPairs = 0;
  let exactReversals = 0;
  let partialRefunds = 0;
  let partyNamesAligned = 0;
  const matchedCreditIndices = new Set();

  for (let i = 0; i < rows.length; i++) {
    if (rows[i].direction !== 'debit') continue;
    const key = extractPairKey(rows[i]);
    if (!key) continue;
    if (!debitsByKey.has(key)) debitsByKey.set(key, []);
    debitsByKey.get(key).push(i);
  }

  for (let i = 0; i < rows.length; i++) {
    const cr = rows[i];
    if (!isReversalCredit(cr)) continue;
    const key = extractPairKey(cr);
    if (!key) continue;
    const drList = debitsByKey.get(key);
    if (!drList || drList.length === 0) continue;

    const drIdx = drList.shift();
    const dr = rows[drIdx];
    const drAmt = Math.abs(Number(dr.amount ?? 0));
    const crAmt = Math.abs(Number(cr.amount ?? 0));
    const isExact = drAmt > 0 && crAmt > 0 && Math.abs(drAmt - crAmt) < 0.005;
    const isPartial = drAmt > 0 && crAmt > 0 && crAmt < drAmt;

    reconciledPairs++;
    matchedCreditIndices.add(i);
    if (isExact) exactReversals++;
    else if (isPartial) partialRefunds++;

    const alignedPartyRaw = chooseStrongerParty(dr.counterparty ?? dr.merchant_name, cr.counterparty ?? cr.merchant_name);
    const alignedParty = alignedPartyRaw
      ? alignedPartyRaw
          .replace(/\bPvr Limi\b/i, 'Pvr Limited')
          .replace(/\bIrctc\b/g, 'IRCTC')
      : null;
    if (alignedParty) {
      if ((dr.counterparty ?? dr.merchant_name) !== alignedParty) {
        dr.counterparty = alignedParty;
        if ('merchant_name' in dr) dr.merchant_name = alignedParty;
        partyNamesAligned++;
      }
      if ((cr.counterparty ?? cr.merchant_name) !== alignedParty) {
        cr.counterparty = alignedParty;
        if ('merchant_name' in cr) cr.merchant_name = alignedParty;
        partyNamesAligned++;
      }
    }

    const rail = String(cr.paymentRail ?? cr.payment_rail ?? '').toLowerCase();
    const crNarr = String(cr.rawNarration ?? cr.narration ?? cr.merchant_raw ?? '');
    const isUpiCreditAdjustment = /^UPI(?:AB|AR)?[/|: -]+CREDIT\s+ADJUSTMENT\b/i.test(crNarr);
    cr.category = 'Refunds & Reversals';
    cr.reconciliation = {
      type: isExact ? 'exact_reversal' : isPartial ? 'partial_refund' : 'reversal_match',
      pair_key: key,
      ...(isPartial ? {net_amount: Number((drAmt - crAmt).toFixed(2))} : {}),
    };
    dr.reconciliation = {
      type: isExact ? 'exact_reversal_origin' : isPartial ? 'partial_refund_origin' : 'reversal_origin',
      pair_key: key,
      ...(isPartial ? {net_amount: Number((drAmt - crAmt).toFixed(2))} : {}),
    };
    if (alignedParty) {
      if (isUpiCreditAdjustment) {
        cr.title = `UPI Credit Adjustment From ${alignedParty}`;
      } else {
        const prefix = rail === 'card' ? 'Card Refund From' : 'UPI Refund From';
        if (rail === 'upi' || rail === 'card' || /^UPI[/|:-]/i.test(crNarr)) {
          cr.title = `${prefix} ${alignedParty}`;
        }
      }
    }
  }

  return {
    rows,
    reconciledPairs,
    exactReversals,
    partialRefunds,
    partyNamesAligned,
    matchedCreditIndices,
  };
}

/**
 * Pure entity consistency reconciler.
 * Clusters recurring non-reversal rows sharing the same exact non-generic payee key
 * and unifies conflicting categories to the majority/highest-confidence non-Other label.
 */
export function reconcileEntityConsistency(inputRows) {
  const rows = inputRows.map((r) => ({...r}));
  const clusters = new Map();
  let entityCategoriesAligned = 0;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (isReversalCredit(r) || r.category === 'Refunds & Reversals') continue;
    const key = normalizePayeeKey(r.counterparty ?? r.merchant_name);
    if (!key) continue;
    const narr = String(r.rawNarration ?? r.narration ?? r.merchant_raw ?? '');
    const cue = /\b(?:emi|loan)\b/i.test(narr)
      ? 'loan'
      : /\b(?:salary|payroll)\b/i.test(narr)
        ? 'salary'
        : /\b(?:div|idv|dividend)\b/i.test(narr)
          ? 'div'
          : 'std';
    const bucketKey = `${r.direction}|${cue}|${key}`;
    if (!clusters.has(bucketKey)) clusters.set(bucketKey, []);
    clusters.get(bucketKey).push(i);
  }

  for (const indices of clusters.values()) {
    if (indices.length < 2) continue;
    const counts = new Map();
    const confSums = new Map();
    for (const idx of indices) {
      const cat = String(rows[idx].category ?? '').trim();
      if (!cat || cat === 'Other') continue;
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
      confSums.set(cat, (confSums.get(cat) ?? 0) + Number(rows[idx].confidence ?? 0.5));
    }
    if (counts.size === 0) continue;
    let bestCat = null;
    let bestScore = -1;
    let bestConf = -1;
    for (const [cat, cnt] of counts.entries()) {
      const cf = confSums.get(cat) ?? 0;
      if (cnt > bestScore || (cnt === bestScore && cf > bestConf)) {
        bestCat = cat;
        bestScore = cnt;
        bestConf = cf;
      }
    }
    if (!bestCat) continue;
    for (const idx of indices) {
      if (rows[idx].category !== bestCat) {
        rows[idx].category = bestCat;
        entityCategoriesAligned++;
      }
    }
  }

  return {rows, entityCategoriesAligned};
}

function isIftTransferRow(row) {
  const narr = String(row.rawNarration ?? row.narration ?? row.merchant_raw ?? '');
  const rail = String(row.paymentRail ?? row.payment_rail ?? '').toLowerCase();
  return (
    /^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]/i.test(narr) ||
    (rail === 'internet_banking' && String(row.category ?? '') === 'Transfers')
  );
}

function normalizeNameTokens(name) {
  return String(name ?? '')
    .trim()
    .replace(/^(?:mr|mrs|ms|dr)\.?\s+/i, '')
    .replace(/[^a-zA-Z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .split(' ')
    .filter(Boolean);
}

/**
 * Pure intra-statement truncated IFT/BLKIFT name completion.
 * Expands a name ending in a single initial ("Mr. First Middle J") when another
 * IFT row on the same statement has a unique full match ("First Middle Jain").
 * Leaves non-IFT merchant rows (e.g., "SPORTS G") untouched.
 */
function completeTruncatedIftNames(rows) {
  let expandedCount = 0;
  const fullCandidates = new Map(); // normalized full key -> display name

  for (const r of rows) {
    if (!isIftTransferRow(r)) continue;
    const rawParty = String(r.counterparty ?? r.merchant_name ?? '').trim();
    if (!rawParty) continue;
    const tokens = normalizeNameTokens(rawParty);
    if (tokens.length < 2) continue;
    const last = tokens[tokens.length - 1];
    if (last.length < 2) continue;
    const key = tokens.join(' ');
    const cleanedDisplay = rawParty.replace(/^(?:mr|mrs|ms|dr)\.?\s+/i, '').trim();
    if (!fullCandidates.has(key) || cleanedDisplay.length > fullCandidates.get(key).length) {
      fullCandidates.set(key, cleanedDisplay);
    }
  }

  for (const r of rows) {
    if (!isIftTransferRow(r)) continue;
    const rawParty = String(r.counterparty ?? r.merchant_name ?? '').trim();
    if (!rawParty) continue;
    const tokens = normalizeNameTokens(rawParty);
    if (tokens.length < 2) continue;
    const last = tokens[tokens.length - 1];
    if (last.length !== 1 || !/^[a-z]$/.test(last)) continue;

    const prefix = tokens.slice(0, -1).join(' ');
    const matches = new Set();
    for (const [fullKey, display] of fullCandidates.entries()) {
      const fTokens = fullKey.split(' ');
      if (fTokens.length !== tokens.length) continue;
      if (fTokens.slice(0, -1).join(' ') !== prefix) continue;
      const fLast = fTokens[fTokens.length - 1];
      if (fLast.length > 1 && fLast.startsWith(last)) {
        matches.add(display);
      }
    }
    if (matches.size === 1) {
      const fullName = [...matches][0];
      if (r.counterparty !== fullName) {
        if (typeof r.title === 'string' && rawParty && r.title.includes(rawParty)) {
          r.title = r.title.replace(rawParty, fullName);
        }
        r.counterparty = fullName;
        if ('merchant_name' in r) r.merchant_name = fullName;
        expandedCount++;
      }
    }
  }

  return expandedCount;
}

/**
 * Full pure statement-level reconciliation pass:
 *   1. Pair reversals & refunds by UTR / POS trace
 *   2. Reconcile entity category consistency
 *   3. Enforce rail <-> label contradiction guard & compute internal ca_review_reason
 */
export function reconcileStatementClassifications(inputRows) {
  if (!Array.isArray(inputRows) || inputRows.length === 0) {
    return {
      rows: [],
      telemetry: {
        reconciled_pairs: 0,
        exact_reversals: 0,
        partial_refunds: 0,
        party_names_aligned: 0,
        entity_categories_aligned: 0,
        rail_label_fixes: 0,
        review_flagged_rows: 0,
      },
    };
  }

  const paired = pairStatementReversals(inputRows);
  const consistent = reconcileEntityConsistency(paired.rows);
  const rows = consistent.rows;
  const iftNamesExpanded = completeTruncatedIftNames(rows);

  let railLabelFixes = 0;
  let reviewFlaggedRows = 0;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const narr = String(r.rawNarration ?? r.narration ?? r.merchant_raw ?? '');
    let rail = String(r.paymentRail ?? r.payment_rail ?? '').toLowerCase();
    const dir = r.direction;
    let title = String(r.title ?? '');
    let fixed = false;

    if (/^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]/i.test(narr) && rail !== 'internet_banking') {
      rail = 'internet_banking';
      r.paymentRail = 'internet_banking';
      if ('payment_rail' in r) r.payment_rail = 'internet_banking';
      fixed = true;
    }

    const isUpiRow = rail === 'upi' || /^UPI(?:AB|AR|LITE)?[/|:-]/i.test(narr);
    if (isUpiRow) {
      if (rail !== 'upi') {
        rail = 'upi';
        r.paymentRail = 'upi';
        if ('payment_rail' in r) r.payment_rail = 'upi';
      }
      if (/^Card Payment To\b/i.test(title)) {
        title = title.replace(/^Card Payment To\b/i, 'UPI Payment To');
        fixed = true;
      } else if (/^Card Refund From\b/i.test(title)) {
        title = title.replace(/^Card Refund From\b/i, 'UPI Refund From');
        fixed = true;
      }
    } else if (rail === 'card' && /^UPI Payment To\b/i.test(title)) {
      title = title.replace(/^UPI Payment To\b/i, 'Card Payment To');
      fixed = true;
    }

    if (dir === 'credit') {
      if (/^((?:UPI|IMPS|NEFT|RTGS|Card|Internal Bank|NACH|Cheque|Bill)\s+(?:Payment|Transfer|Refund))\s+To\b/i.test(title)) {
        title = title.replace(/^((?:UPI|IMPS|NEFT|RTGS|Card|Internal Bank|NACH|Cheque|Bill)\s+(?:Payment|Transfer|Refund))\s+To\b/i, '$1 From');
        fixed = true;
      } else if (/^Payment To\b/i.test(title)) {
        title = title.replace(/^Payment To\b/i, 'Payment From');
        fixed = true;
      }
    } else if (dir === 'debit') {
      if (/^((?:UPI|IMPS|NEFT|RTGS|Card|Internal Bank|NACH|Cheque|Bill)\s+(?:Payment|Transfer))\s+From\b/i.test(title)) {
        title = title.replace(/^((?:UPI|IMPS|NEFT|RTGS|Card|Internal Bank|NACH|Cheque|Bill)\s+(?:Payment|Transfer))\s+From\b/i, '$1 To');
        fixed = true;
      } else if (/^Payment From\b/i.test(title)) {
        title = title.replace(/^Payment From\b/i, 'Payment To');
        fixed = true;
      }
    }

    if (fixed) {
      r.title = title;
      railLabelFixes++;
    }

    const amt = Math.abs(Number(r.amount ?? 0));
    const isAggOnly = AGGREGATOR_ONLY_RE.test(narr) && !normalizePayeeKey(r.counterparty ?? r.merchant_name);
    let reason = null;
    if (isReversalCredit(r) && !paired.matchedCreditIndices.has(i)) {
      reason = 'unmatched_reversal';
    } else if (amt >= 5000 && (isAggOnly || r.category === 'Other')) {
      reason = isAggOnly ? 'high_value_aggregator_only' : 'high_value_other';
    }

    if (reason) {
      r.ca_review_reason = reason;
      reviewFlaggedRows++;
    }
  }

  return {
    rows,
    telemetry: {
      reconciled_pairs: paired.reconciledPairs,
      exact_reversals: paired.exactReversals,
      partial_refunds: paired.partialRefunds,
      party_names_aligned: paired.partyNamesAligned + iftNamesExpanded,
      entity_categories_aligned: consistent.entityCategoriesAligned,
      rail_label_fixes: railLabelFixes,
      review_flagged_rows: reviewFlaggedRows,
    },
  };
}
