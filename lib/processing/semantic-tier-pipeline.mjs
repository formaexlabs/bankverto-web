import {lookupMerchantRegistryBatch} from './merchant-registry.mjs';
import {categorySlug} from '../semantic-enrichment.mjs';

const DEFAULT_REGISTRY_TIMEOUT_MS = 5_000;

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

/**
 * Strictly ordered Stage 8 classification pipeline:
 *   Tier 1: deterministic rail/event/brand guards (highest priority; never overridden)
 *   Tier 2: public_merchant_registry batched RPC lookup (unresolved Tier 1 misses only)
 *   Tier 3: LLM contextual classification (remaining misses only)
 *
 * Fail-open guarantee: if Tier 2 errors or times out, unresolved rows pass untouched to Tier 3.
 * Privacy guarantee: logs aggregate counts only; never emits narrations, VPAs, or aliases.
 */
export async function classifyStage8WithRegistry({
  rows,
  catalogue,
  workspaceType = 'personal',
  country = 'IN',
  registryDb = null,
  registryTimeoutMs = DEFAULT_REGISTRY_TIMEOUT_MS,
  tier1Classify,
  llmClassify,
  lookupBatch = lookupMerchantRegistryBatch,
  diagnostic = () => {},
}) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const kindMap = buildCatalogueKindMap(catalogue);
  const resolved = new Array(rows.length).fill(null);

  // --- Tier 1: deterministic rail / event / brand guards ---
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

  // --- Tier 2: public_merchant_registry (1 batched RPC call on Tier 1 misses only) ---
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

  // --- Tier 3: LLM contextual classification (remaining misses only) ---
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
    tier1_hits: tier1Hits,
    registry_hits: registryHits,
    llm_rows: llmRows,
    registry_ms: registryMs,
    registry_failed: registryFailed,
  });

  return resolved.filter(Boolean);
}
