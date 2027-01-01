import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import {classifyStage8WithRegistry} from '../lib/processing/semantic-tier-pipeline.mjs';
import {resolveCategoryId} from '../lib/processing/category-resolver.ts';

const require = createRequire(import.meta.url);

function loadTier1Classifier() {
  const parserExports = ts.transpileModule(
    readFileSync(new URL('../lib/universal-narration-parser.ts', import.meta.url), 'utf8'),
    {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true}},
  ).outputText;
  const parserMod = {exports: {}};
  vm.runInNewContext(parserExports, {
    module: parserMod,
    exports: parserMod.exports,
    require: (id) => (id === './transaction-intelligence.mjs' ? require('../lib/transaction-intelligence.mjs') : require(id)),
  });

  const transpiled = ts.transpileModule(
    readFileSync(new URL('../lib/processing/tier1-classifier.ts', import.meta.url), 'utf8'),
    {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true}},
  ).outputText;
  const mod = {exports: {}};
  vm.runInNewContext(transpiled, {
    module: mod,
    exports: mod.exports,
    require: (id) => {
      if (id === '../universal-narration-parser') return parserMod.exports;
      if (id === './category-resolver') return {resolveCategoryId};
      return require(id);
    },
  });
  return mod.exports.classifyStatementRowsTier1;
}

const classifyStatementRowsTier1 = loadTier1Classifier();

const CATALOGUE = [
  {id: 0, name: 'Groceries', kind: 'expense'},
  {id: 1, name: 'Food & Dining', kind: 'expense'},
  {id: 2, name: 'Shopping', kind: 'expense'},
  {id: 4, name: 'Transport', kind: 'expense'},
  {id: 18, name: 'Software & SaaS', kind: 'expense'},
  {id: 22, name: 'Dividends & Returns', kind: 'income'},
  {id: 25, name: 'Refunds & Reversals', kind: 'transfer'},
  {id: 26, name: 'Investments', kind: 'transfer'},
  {id: 27, name: 'Transfers', kind: 'transfer'},
  {id: 28, name: 'Loans & EMIs', kind: 'transfer'},
];

const TIER1_CATS = CATALOGUE.map((c) => ({id: String(c.id), name: c.name, kind: c.kind}));

const MOCK_REGISTRY = [
  {
    alias_norm: 'samplebistro',
    display_name: 'Sample Bistro',
    match_mode: 'exact',
    direction: 'dr',
    country_code: 'IN',
    region: 'APAC',
    personal_category: 'Food & Dining',
    ca_category: 'Food & Dining',
    mcc_code: '5812',
    source: 'overture_in',
    confidence: 0.91,
    location_count: 15,
    raw_category: 'restaurant',
  },
  {
    alias_norm: 'ine208a01029',
    display_name: 'Sample Motors Limited',
    match_mode: 'isin',
    direction: 'cr',
    country_code: 'IN',
    region: 'APAC',
    personal_category: 'Dividends & Returns',
    ca_category: 'Dividends & Returns',
    mcc_code: null,
    source: 'nse_equity',
    confidence: 0.99,
    location_count: 1,
    raw_category: 'nse_eq_isin',
  },
  {
    alias_norm: 'sample bank india',
    display_name: 'Sample Bank India Limited',
    match_mode: 'exact',
    direction: 'cr',
    country_code: 'IN',
    region: 'APAC',
    personal_category: 'Dividends & Returns',
    ca_category: 'Dividends & Returns',
    mcc_code: null,
    source: 'nse_equity',
    confidence: 0.96,
    location_count: 1,
    raw_category: 'nse_eq_name',
  },
];

test('Tier 1 beats Tier 2, Tier 2 resolves misses + ISIN without LLM, NEFT bank credit & vyapar pass to Tier 3', async () => {
  let rpcCalls = 0;
  let llmReceived = [];
  let diag = null;

  const rows = [
    // Tier 1 hits (must never be overridden by Tier 2 or sent to Tier 3)
    {direction: 'debit', rawNarration: 'BLKIFT/10012026/INTERNAL', amount: 1000},
    {direction: 'credit', rawNarration: 'UPI/REV/999888777666/ZERODHA/HDFC/zerodhabro/001', amount: 500},
    {direction: 'credit', rawNarration: 'REF/POS-VISA/123456/SAMPLE RETAIL', amount: 250},
    // Tier 2 hits (must be resolved by registry and excluded from Tier 3 payload)
    {direction: 'debit', rawNarration: 'UPI/DR/111222333444/SAMPLEBISTRO/HDFC/samplebistro/01', amount: 420},
    {direction: 'credit', rawNarration: 'CR/SAMPLEMOTORS/INE208A01029000123', amount: 180},
    // Tier 3 misses (plain NEFT credit matching listed name; aggregator-only vyapar.)
    {direction: 'credit', rawNarration: 'NEFT/CR/12345/SAMPLE BANK INDIA/TRANSFER', amount: 9000, paymentRail: 'neft'},
    {direction: 'debit', rawNarration: 'UPI/DR/123/SHOP/HDFC/vyapar.999@hdfcbank/UPI', amount: 300},
  ];

  const registryDb = {
    async rpc(fn) {
      rpcCalls++;
      assert.equal(fn, 'lookup_public_merchants');
      return {data: MOCK_REGISTRY, error: null};
    },
  };

  const results = await classifyStage8WithRegistry({
    rows,
    catalogue: CATALOGUE,
    workspaceType: 'personal',
    country: 'IN',
    registryDb,
    tier1Classify: (inputRows, wt) =>
      classifyStatementRowsTier1({
        rows: inputRows.map((r) => ({
          description: r.rawNarration,
          direction: r.direction,
          amount: r.amount,
          payment_rail: r.paymentRail ?? null,
        })),
        workspaceType: wt,
        categories: TIER1_CATS,
      }),
    llmClassify: async (remainingRows) => {
      llmReceived = remainingRows;
      return remainingRows.map((_, i) => ({
        index: i,
        category: 'Transfers',
        categorySlug: 'transfers',
        title: 'LLM Classified Row',
        counterparty: null,
        evidence: 'llm',
        kind: 'transfer',
        isP2p: true,
        confidence: 0.72,
        reviewReason: null,
        model: 'test-llm',
      }));
    },
    diagnostic: (d) => {
      diag = d;
    },
  });

  // Single batched RPC call for Tier 1 misses only
  assert.equal(rpcCalls, 1);
  assert.equal(results.length, rows.length);

  // Verify original indices & exact tier outcomes
  const byIdx = new Map(results.map((r) => [r.index, r]));
  assert.equal(byIdx.get(0).category, 'Transfers');
  assert.equal(byIdx.get(0).model, 'tier1_deterministic');
  assert.equal(byIdx.get(1).category, 'Refunds & Reversals');
  assert.equal(byIdx.get(1).model, 'tier1_deterministic');
  assert.equal(byIdx.get(2).category, 'Refunds & Reversals');
  assert.equal(byIdx.get(2).model, 'tier1_deterministic');

  assert.equal(byIdx.get(3).category, 'Food & Dining');
  assert.equal(byIdx.get(3).model, 'registry:overture_in');
  assert.equal(byIdx.get(4).category, 'Dividends & Returns');
  assert.equal(byIdx.get(4).model, 'registry:nse_equity');

  // Plain NEFT bank credit & vyapar. must NOT hit Tier 2 Dividends/SaaS — sent to Tier 3
  assert.equal(llmReceived.length, 2);
  assert.equal(byIdx.get(5).model, 'test-llm');
  assert.equal(byIdx.get(6).model, 'test-llm');

  // Aggregate diagnostic counts only (no narrations or PII)
  assert.equal(diag.tier1_hits, 3);
  assert.equal(diag.registry_hits, 2);
  assert.equal(diag.llm_rows, 2);
  assert.equal(diag.registry_failed, false);
  assert.ok(!('rawNarration' in diag));
});

test('Tier 2 RPC timeout/error fails open to Tier 3 without throwing or dropping rows', async () => {
  let diag = null;
  const rows = [
    {direction: 'debit', rawNarration: 'UPI/DR/111222333444/SAMPLEBISTRO/HDFC/samplebistro/01', amount: 420},
  ];
  const slowDb = {
    async rpc() {
      await new Promise((r) => setTimeout(r, 150));
      return {data: MOCK_REGISTRY, error: null};
    },
  };
  const results = await classifyStage8WithRegistry({
    rows,
    catalogue: CATALOGUE,
    registryDb: slowDb,
    registryTimeoutMs: 20,
    tier1Classify: () => [{categoryName: null, merchantName: null, transactionLabel: '', paymentRail: 'upi', categoryConfidence: null, categoryRationale: null}],
    llmClassify: async (remaining) =>
      remaining.map((_, i) => ({
        index: i,
        category: 'Food & Dining',
        categorySlug: 'food-dining',
        title: 'Fallback LLM Row',
        counterparty: null,
        evidence: 'llm',
        kind: 'expense',
        isP2p: false,
        confidence: 0.8,
        reviewReason: null,
        model: 'test-llm',
      })),
    diagnostic: (d) => {
      diag = d;
    },
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].model, 'test-llm');
  assert.equal(diag.registry_failed, true);
  assert.equal(diag.registry_hits, 0);
  assert.equal(diag.llm_rows, 1);
});
