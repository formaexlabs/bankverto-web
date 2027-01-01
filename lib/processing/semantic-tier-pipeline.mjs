import {lookupMerchantRegistryBatch, lookupMerchantRegistryHints} from './merchant-registry.mjs';
import {categorySlug} from '../semantic-enrichment.mjs';

const DEFAULT_REGISTRY_TIMEOUT_MS = 5_000;

export function resolveSemanticPipelineMode(env = process.env) {
  const raw = String(env?.SEMANTIC_PIPELINE_MODE ?? '').trim().toLowerCase();
  return raw === 'short_circuit' ? 'short_circuit' : 'grounded_ai';
}

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('registry_timeout')), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function buildCatalogueKindMap(catalogue) {
  const map = new Map();
  if (Array.isArray(catalogue)) {
    for (const c of catalogue) {
      if (c && typeof c.name === 'string') {
        map.set(c.name, c.kind || 'expense');
      }
    }
  }
  return map;
}

function inferIntent(categoryName, direction) {
  if (categoryName === 'Dividends & Returns' || categoryName === 'Investments') return 'investment';
  if (categoryName === 'Refunds & Reversals') return 'refund';
  if (categoryName === 'Loans & EMIs') return 'emi';
  if (categoryName === 'Fees & Charges' || categoryName === 'Interest Income') return 'fee';
  if (categoryName === 'Taxes & Government') return 'tax';
  if (categoryName === 'Salary & Payroll') return 'salary';
  if (categoryName === 'Cash & ATM' || categoryName === 'Cash Deposits') return 'cash';
  if (categoryName === 'Transfers' || categoryName === 'Personal Transfer') {
    return direction === 'credit' ? 'transfer_in' : 'transfer_out';
  }
  if (categoryName === 'Subscriptions') return 'subscription';
  return 'purchase';
}

function buildProposal({index, categoryName, title, counterparty, rail, confidence, reason, model, direction, kindMap, evidence}) {
  const kind = kindMap.get(categoryName) ?? (direction === 'credit' ? 'income' : 'expense');
  return {
    index,
    category: categoryName,
    categorySlug: categorySlug(categoryName),
    title: title || counterparty || categoryName,
    counterparty: counterparty || null,
    evidence: evidence || 'deterministic',
    kind,
    isP2p: false,
    confidence: Number.isFinite(confidence) ? confidence : 0.9,
    reviewReason: reason || null,
    model: model || null,
    transactionIntent: inferIntent(categoryName, direction),
    paymentRail: rail || null,
  };
}

function applyContradictionGuard(proposal, sourceRow, kindMap) {
  if (!proposal || !sourceRow) return {proposal, corrected: false};
  const narr = String(sourceRow.rawNarration ?? sourceRow.narration ?? '');
  const dir = sourceRow.direction;
  let corrected = false;
  let next = proposal;

  const isFinIftEmi = /^FIN[_\s-]*IFT\b/i.test(narr) && /emi\s*debit/i.test(narr);
  const isBlinkitHallucination =
    /^(?:BLKIFT|FIN[_\s-]*IFT|IFT)[/|: -]/i.test(narr) &&
    !/\b(?:REV|REF|REVERSAL|REFUND)\b/i.test(narr) &&
    (/blinkit/i.test(String(next.counterparty ?? '')) ||
      /blinkit/i.test(String(next.title ?? '')) ||
      String(next.category ?? '') === 'Groceries');

  if (isBlinkitHallucination || (isFinIftEmi && String(next.category ?? '') !== 'Loans & EMIs')) {
    const targetCat = isFinIftEmi ? 'Loans & EMIs' : 'Transfers';
    next = {
      ...next,
      category: targetCat,
      categorySlug: categorySlug(targetCat),
      kind: kindMap.get(targetCat) ?? 'transfer',
      counterparty: isFinIftEmi ? 'Loan Account (EMI Adjustment)' : 'Internal Account',
      title: isFinIftEmi
        ? 'Loan EMI Adjustment'
        : dir === 'credit'
          ? 'Internal Bank Transfer From Internal Account'
          : 'Internal Bank Transfer To Internal Account',
      paymentRail: 'internet_banking',
      transactionIntent: inferIntent(targetCat, dir),
    };
    corrected = true;
  }

  const isUpiReversalCredit = dir === 'credit' && /^UPI(?:AB|AR)?[/|:-]+(?:REV|REF)\b/i.test(narr);
  if (isUpiReversalCredit) {
    const badCat = String(next.category ?? '') !== 'Refunds & Reversals';
    const badLabel = /card\s+refund/i.test(String(next.title ?? ''));
    if (badCat || badLabel) {
      next = {
        ...next,
        category: 'Refunds & Reversals',
        categorySlug: categorySlug('Refunds & Reversals'),
        kind: kindMap.get('Refunds & Reversals') ?? 'transfer',
        title: String(next.title ?? '').replace(/card\s+refund/gi, 'UPI Refund') || 'UPI Refund',
        paymentRail: 'upi',
        transactionIntent: 'refund',
      };
      corrected = true;
    }
  }

  const isRefPosVisaCredit = dir === 'credit' && /^REF\/POS[- ]?VISA\b/i.test(narr);
  if (isRefPosVisaCredit && String(next.category ?? '') !== 'Refunds & Reversals') {
    next = {
      ...next,
      category: 'Refunds & Reversals',
      categorySlug: categorySlug('Refunds & Reversals'),
      kind: kindMap.get('Refunds & Reversals') ?? 'transfer',
      paymentRail: 'card',
      transactionIntent: 'refund',
    };
    corrected = true;
  }

  // Guard ambiguous P2P UPI/CR credits from AI variance routing them into Income.
  const rail = String(next.paymentRail ?? sourceRow.paymentRail ?? sourceRow.payment_rail ?? '').toLowerCase();
  const isUpiCredit = dir === 'credit' && (rail === 'upi' || /^UPI(?:AB|AR|LITE)?[/|:-]/i.test(narr));
  const isReversalOrLiteRefund =
    /^UPI(?:AB|AR)?[/|:-]+(?:REV|REF)\b/i.test(narr) ||
    /^UPI(?:AB|AR)?[/|: -]+CREDIT\s+ADJUSTMENT\b/i.test(narr) ||
    /^UPI\s*LITE\s*[/|: -]*\s*REFUND\b/i.test(narr);
  const amtNum = Number(sourceRow.amount ?? 0);
  const isPennyDrop =
    /\b(?:idfy|decfin|penny\s*drop|kyc\s*verif)\b/i.test(narr) ||
    (Number.isFinite(amtNum) && amtNum > 0 && amtNum <= 2 && /\b(?:verif|test|drop|imps|dscnb)\b/i.test(narr));
  const hasIncomeOrBusinessCue =
    /\b(?:salary|payroll|stipend|bonus|invoice|client|vendor|refund|dividend|interest|rent|commission|cashback|reward|settlement|payout|freelance)\b/i.test(narr);
  const hasCorporateSenderCue =
    /\b(?:pvt\.?\s*ltd|private\s+limited|limited|ltd\.?|llp|technologies|consultants?|consulting|enterprises?|traders|industries|associates|logistics|infotech|software|solutions)\b/i.test(
      `${narr} ${next.counterparty ?? ''}`,
    );
  const catName = String(next.category ?? '');
  const catKind = kindMap.get(catName) ?? next.kind;
  const PROTECTED_CREDIT_CATEGORIES = new Set([
    'Dividends & Returns',
    'Interest Income',
    'Refunds & Reversals',
    'Transfers',
    'Business & Client Receipts',
  ]);
  const isAmbiguousIncomeCategory =
    !PROTECTED_CREDIT_CATEGORIES.has(catName) &&
    (catName === 'Income' || catName === 'Other Income' || catKind === 'income');

  if (
    isUpiCredit &&
    !isReversalOrLiteRefund &&
    !isPennyDrop &&
    !hasIncomeOrBusinessCue &&
    !hasCorporateSenderCue &&
    isAmbiguousIncomeCategory
  ) {
    next = {
      ...next,
      category: 'Personal Transfer',
      categorySlug: categorySlug('Personal Transfer'),
      kind: kindMap.get('Personal Transfer') ?? 'transfer',
      paymentRail: 'upi',
      transactionIntent: 'transfer_in',
    };
    corrected = true;
  }

  return {proposal: next, corrected};
}

/**
 * Stage 8 classification pipeline supporting two modes (SEMANTIC_PIPELINE_MODE):
 *   - 'grounded_ai' (default): run Tier 1 + Tier 2 as compact grounding hints (t1, ref),
 *     send ALL rows to Tier 3 AI, and apply minimal post-AI contradiction guard.
 *   - 'short_circuit': resolve Tier 1 -> Tier 2 -> Tier 3 (legacy 9fe22532 behavior).
 *
 * Fail-open guarantee: if Tier 2 errors or times out, AI still receives all rows.
 * Privacy guarantee: logs aggregate counts only; never emits narrations, VPAs, or aliases.
 */
export async function classifyStage8WithRegistry({
  rows,
  catalogue,
  workspaceType = 'personal',
  country = 'IN',
  mode = resolveSemanticPipelineMode(),
  registryDb = null,
  registryTimeoutMs = DEFAULT_REGISTRY_TIMEOUT_MS,
  tier1Classify,
  llmClassify,
  lookupBatch = lookupMerchantRegistryBatch,
  lookupHints = lookupMerchantRegistryHints,
  diagnostic = () => {},
}) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const kindMap = buildCatalogueKindMap(catalogue);

  if (mode === 'grounded_ai') {
    const tier1Results = typeof tier1Classify === 'function' ? tier1Classify(rows, workspaceType) : [];
    let t1HintRows = 0;

    let registryHintMap = new Map();
    let registryMs = 0;
    let registryFailed = false;

    if (registryDb) {
      const lookupRows = rows.map((r) => ({
        description: r.rawNarration ?? r.narration ?? '',
        narration: r.rawNarration ?? r.narration ?? '',
        direction: r.direction,
        payment_rail: r.paymentRail ?? r.payment_rail ?? null,
      }));
      const t0 = Date.now();
      try {
        const res = await withTimeout(
          lookupHints(registryDb, lookupRows, {country, limit: 2}),
          registryTimeoutMs,
        );
        if (res && res.hints instanceof Map) {
          registryHintMap = res.hints;
          registryFailed = Boolean(res.failed);
        }
      } catch {
        registryFailed = true;
        registryHintMap = new Map();
      }
      registryMs = Date.now() - t0;
    }

    let registryHintRows = 0;
    const groundedRows = rows.map((r, i) => {
      const t1 = tier1Results?.[i];
      const hasT1 = Boolean(t1 && (t1.categoryName || t1.paymentRail || t1.transactionLabel));
      const t1Hint = hasT1
        ? {
            ...(t1.paymentRail ? {r: t1.paymentRail} : {}),
            ...(t1.categoryName ? {c: t1.categoryName} : {}),
            ...(t1.transactionLabel ? {l: t1.transactionLabel} : {}),
          }
        : null;
      if (t1Hint && Object.keys(t1Hint).length > 0) t1HintRows++;

      const regEntries = registryHintMap.get(i) ?? [];
      const refHints = regEntries
        .map((e) => {
          const cat = workspaceType === 'ca' ? e.ca_category : e.personal_category;
          if (!cat || (!kindMap.has(cat) && cat !== 'Other')) return null;
          return {
            n: e.display_name,
            c: cat,
            m: e.match_mode,
            s: e.source,
          };
        })
        .filter(Boolean);
      if (refHints.length > 0) registryHintRows++;

      return {
        ...r,
        ...(refHints.length > 0 ? {ref: refHints} : {}),
        ...(t1Hint && Object.keys(t1Hint).length > 0 ? {t1: t1Hint} : {}),
      };
    });

    const llmProposals = typeof llmClassify === 'function' ? await llmClassify(groundedRows) : [];
    let guardCorrections = 0;
    const finalProposals = [];
    if (Array.isArray(llmProposals)) {
      for (const p of llmProposals) {
        if (!p || !Number.isInteger(p.index) || !rows[p.index]) continue;
        const {proposal, corrected} = applyContradictionGuard(p, rows[p.index], kindMap);
        if (corrected) guardCorrections++;
        finalProposals.push(proposal);
      }
    }

    diagnostic({
      stage: 'semantic_tier_pipeline',
      mode: 'grounded_ai',
      rows_total: rows.length,
      t1_hint_rows: t1HintRows,
      registry_hint_rows: registryHintRows,
      llm_rows: groundedRows.length,
      guard_corrections: guardCorrections,
      registry_ms: registryMs,
      registry_failed: registryFailed,
    });

    return finalProposals;
  }

  // --- Legacy 'short_circuit' mode (9fe22532 behavior) ---
  const resolved = new Array(rows.length).fill(null);

  let tier1Hits = 0;
  const tier1Results = typeof tier1Classify === 'function' ? tier1Classify(rows, workspaceType) : [];
  const tier1MissIndices = [];

  for (let i = 0; i < rows.length; i++) {
    const t1 = tier1Results?.[i];
    if (t1 && t1.categoryName) {
      resolved[i] = buildProposal({
        index: i,
        categoryName: t1.categoryName,
        title: t1.transactionLabel,
        counterparty: t1.merchantName,
        rail: t1.paymentRail,
        confidence: t1.categoryConfidence ?? 0.94,
        reason: null,
        model: 'tier1_deterministic',
        direction: rows[i].direction,
        kindMap,
        evidence: t1.categoryRationale || 'tier1_deterministic',
      });
      tier1Hits++;
    } else {
      tier1MissIndices.push(i);
    }
  }

  let registryHits = 0;
  let registryMs = 0;
  let registryFailed = false;
  const llmIndices = [];

  if (tier1MissIndices.length > 0 && registryDb) {
    const missRows = tier1MissIndices.map((idx) => ({
      description: rows[idx].rawNarration ?? rows[idx].narration ?? '',
      narration: rows[idx].rawNarration ?? rows[idx].narration ?? '',
      direction: rows[idx].direction,
      payment_rail: rows[idx].paymentRail ?? rows[idx].payment_rail ?? null,
    }));

    const t0 = Date.now();
    let hitMap = new Map();
    try {
      hitMap = await withTimeout(
        lookupBatch(registryDb, missRows, {country}),
        registryTimeoutMs,
      );
      if (!(hitMap instanceof Map)) hitMap = new Map();
    } catch {
      registryFailed = true;
      hitMap = new Map();
    }
    registryMs = Date.now() - t0;

    for (let m = 0; m < tier1MissIndices.length; m++) {
      const origIdx = tier1MissIndices[m];
      const hit = hitMap.get(m);
      if (hit) {
        const targetCategory = workspaceType === 'ca' ? hit.ca_category : hit.personal_category;
        if (targetCategory && (kindMap.has(targetCategory) || targetCategory === 'Other')) {
          const dir = rows[origIdx].direction;
          const title =
            hit.source === 'nse_equity' && hit.match_mode === 'isin'
              ? `NACH Dividend Credit From ${hit.display_name}`
              : `${dir === 'credit' ? 'Payment From' : 'Payment To'} ${hit.display_name}`;
          resolved[origIdx] = buildProposal({
            index: origIdx,
            categoryName: targetCategory,
            title,
            counterparty: hit.display_name,
            rail: rows[origIdx].paymentRail ?? rows[origIdx].payment_rail ?? null,
            confidence: Number(hit.confidence ?? 0.9),
            reason: null,
            model: `registry:${hit.source}`,
            direction: dir,
            kindMap,
            evidence: `public_merchant_registry:${hit.source}`,
          });
          registryHits++;
          continue;
        }
      }
      llmIndices.push(origIdx);
    }
  } else {
    llmIndices.push(...tier1MissIndices);
  }

  const llmRows = llmIndices.length;
  if (llmRows > 0 && typeof llmClassify === 'function') {
    const llmInput = llmIndices.map((idx) => rows[idx]);
    const llmProposals = await llmClassify(llmInput);
    if (Array.isArray(llmProposals)) {
      for (const p of llmProposals) {
        if (!p || !Number.isInteger(p.index)) continue;
        const origIdx = llmIndices[p.index];
        if (origIdx === undefined || resolved[origIdx] !== null) continue;
        resolved[origIdx] = {...p, index: origIdx};
      }
    }
  }

  diagnostic({
    stage: 'semantic_tier_pipeline',
    mode: 'short_circuit',
    rows_total: rows.length,
    tier1_hits: tier1Hits,
    registry_hits: registryHits,
    llm_rows: llmRows,
    registry_ms: registryMs,
    registry_failed: registryFailed,
  });

  return resolved.filter(Boolean);
}
