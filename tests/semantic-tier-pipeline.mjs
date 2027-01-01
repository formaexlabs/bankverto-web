import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import {classifyStage8WithRegistry, resolveSemanticPipelineMode} from '../lib/processing/semantic-tier-pipeline.mjs';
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
  {
    alias_norm: 'vyapar',
    display_name: 'Vyapar',
    match_mode: 'exact',
    direction: 'dr',
    country_code: 'IN',
    region: 'APAC',
    personal_category: 'Software & SaaS',
    ca_category: 'Software & SaaS',
    mcc_code: '5734',
    source: 'overture_in',
    confidence: 0.9,
    location_count: 20,
    raw_category: 'software',
  },
];

test('resolveSemanticPipelineMode defaults to grounded_ai and honors short_circuit', () => {
  assert.equal(resolveSemanticPipelineMode({}), 'grounded_ai');
  assert.equal(resolveSemanticPipelineMode({SEMANTIC_PIPELINE_MODE: 'short_circuit'}), 'short_circuit');
  assert.equal(resolveSemanticPipelineMode({SEMANTIC_PIPELINE_MODE: 'GROUNDED_AI'}), 'grounded_ai');
});

test('grounded_ai sends ALL rows with compact ref/t1 hints, omits empty hints, and guards AI hallucinations', async () => {
  let rpcCalls = 0;
  let llmReceived = [];
  let diag = null;

  const rows = [
    {direction: 'debit', rawNarration: 'BLKIFT/10012026/INTERNAL', amount: 1000},
    {direction: 'credit', rawNarration: 'UPI/REV/999888777666/ZERODHA/HDFC/zerodhabro/001', amount: 500},
    {direction: 'credit', rawNarration: 'REF/POS-VISA/123456/SAMPLE RETAIL', amount: 250},
    {direction: 'debit', rawNarration: 'UPI/DR/111222333444/SAMPLEBISTRO/HDFC/samplebistro/01', amount: 420},
    {direction: 'credit', rawNarration: 'CR/SAMPLEMOTORS/INE208A01029000123', amount: 180},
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
    mode: 'grounded_ai',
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
    llmClassify: async (allRows) => {
      llmReceived = allRows;
      // Simulate classic Gemma 4 hallucinations on rows 0, 1, 2
      return [
        {index: 0, category: 'Groceries', categorySlug: 'groceries', title: 'Blinkit Order', counterparty: 'Blinkit', kind: 'expense', isP2p: false, confidence: 0.85, model: 'test-llm'},
        {index: 1, category: 'Investments', categorySlug: 'investments', title: 'Card Refund From Zerodha', counterparty: 'Zerodha', kind: 'transfer', isP2p: false, confidence: 0.9, model: 'test-llm'},
        {index: 2, category: 'Shopping', categorySlug: 'shopping', title: 'Sample Retail', counterparty: 'Sample Retail', kind: 'expense', isP2p: false, confidence: 0.8, model: 'test-llm'},
        {index: 3, category: 'Food & Dining', categorySlug: 'food-dining', title: 'UPI Payment To Sample Bistro', counterparty: 'Sample Bistro', kind: 'expense', isP2p: false, confidence: 0.92, model: 'test-llm'},
        {index: 4, category: 'Dividends & Returns', categorySlug: 'dividends-and-returns', title: 'NACH Dividend Credit From Sample Motors', counterparty: 'Sample Motors', kind: 'income', isP2p: false, confidence: 0.98, model: 'test-llm'},
        {index: 5, category: 'Transfers', categorySlug: 'transfers', title: 'NEFT Transfer From Sample Bank India', counterparty: 'Sample Bank India', kind: 'transfer', isP2p: false, confidence: 0.88, model: 'test-llm'},
        {index: 6, category: 'Transfers', categorySlug: 'transfers', title: 'UPI Payment To Shop', counterparty: 'Shop', kind: 'transfer', isP2p: true, confidence: 0.7, model: 'test-llm'},
      ];
    },
    diagnostic: (d) => {
      diag = d;
    },
  });

  // Single batched RPC call and ALL 7 rows sent to LLM
  assert.equal(rpcCalls, 1);
  assert.equal(llmReceived.length, rows.length);
  assert.equal(results.length, rows.length);

  // Compact hints attached where present
  assert.equal(llmReceived[0].t1.c, 'Transfers');
  assert.equal(llmReceived[3].ref[0].n, 'Sample Bistro');
  assert.equal(llmReceived[3].ref[0].c, 'Food & Dining');
  assert.equal(llmReceived[4].ref[0].m, 'isin');
  assert.equal(llmReceived[4].ref[0].c, 'Dividends & Returns');

  // Plain NEFT bank credit & vyapar. must NOT get Dividends/aggregator ref hints
  assert.equal(llmReceived[5].ref, undefined);
  assert.equal(llmReceived[6].ref, undefined);

  // Contradiction guard caught all 3 simulated hallucinations
  const byIdx = new Map(results.map((r) => [r.index, r]));
  assert.equal(byIdx.get(0).category, 'Transfers');
  assert.ok(!/blinkit/i.test(byIdx.get(0).title));
  assert.equal(byIdx.get(1).category, 'Refunds & Reversals');
  assert.ok(!/card\s+refund/i.test(byIdx.get(1).title));
  assert.match(byIdx.get(1).title, /UPI Refund/i);
  assert.equal(byIdx.get(2).category, 'Refunds & Reversals');

  // Aggregate telemetry
  assert.equal(diag.mode, 'grounded_ai');
  assert.equal(diag.rows_total, 7);
  assert.equal(diag.llm_rows, 7);
  assert.equal(diag.guard_corrections, 3);
  assert.equal(diag.registry_hint_rows, 2);
  assert.equal(diag.registry_failed, false);
});

test('grounded_ai omits ref/t1 when empty and fails open on RPC timeout', async () => {
  let diag = null;
  let llmReceived = [];
  const rows = [
    {direction: 'debit', rawNarration: 'UPI/DR/111222333444/UNKNOWN/HDFC/unknown/01', amount: 420},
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
    mode: 'grounded_ai',
    registryDb: slowDb,
    registryTimeoutMs: 20,
    tier1Classify: () => [{categoryName: null, merchantName: null, transactionLabel: '', paymentRail: '', categoryConfidence: null, categoryRationale: null}],
    llmClassify: async (allRows) => {
      llmReceived = allRows;
      return [{index: 0, category: 'Food & Dining', categorySlug: 'food-dining', title: 'Fallback', counterparty: null, kind: 'expense', isP2p: false, confidence: 0.7, model: 'test-llm'}];
    },
    diagnostic: (d) => {
      diag = d;
    },
  });
  assert.equal(results.length, 1);
  assert.equal(llmReceived.length, 1);
  assert.equal(llmReceived[0].ref, undefined);
  assert.equal(llmReceived[0].t1, undefined);
  assert.equal(diag.registry_failed, true);
  assert.equal(diag.llm_rows, 1);
});

test('grounded_ai guard restores Loans & EMIs for FIN_IFT + EMI DEBIT even when AI returns Income', async () => {
  let diag = null;
  const rows = [
    {direction: 'credit', rawNarration: 'FIN_IFT/12345/EMI DEBIT LN009988', amount: 3000},
  ];
  const results = await classifyStage8WithRegistry({
    rows,
    catalogue: CATALOGUE,
    mode: 'grounded_ai',
    llmClassify: async () => [
      {index: 0, category: 'Income', categorySlug: 'income', title: 'Income Credit', counterparty: 'Blinkit', kind: 'income', isP2p: false, confidence: 0.6, model: 'test-llm'},
    ],
    diagnostic: (d) => {
      diag = d;
    },
  });
  assert.equal(results[0].category, 'Loans & EMIs');
  assert.ok(!/blinkit/i.test(results[0].counterparty));
  assert.equal(diag.guard_corrections, 1);
});

test('short_circuit mode preserves 9fe22532 Tier 1 -> Tier 2 -> Tier 3 short-circuiting', async () => {
  let llmReceived = [];
  let diag = null;
  const rows = [
    {direction: 'debit', rawNarration: 'BLKIFT/10012026/INTERNAL', amount: 1000},
    {direction: 'debit', rawNarration: 'UPI/DR/111222333444/SAMPLEBISTRO/HDFC/samplebistro/01', amount: 420},
    {direction: 'credit', rawNarration: 'NEFT/CR/12345/SAMPLE BANK INDIA/TRANSFER', amount: 9000, paymentRail: 'neft'},
  ];
  const registryDb = {
    async rpc() {
      return {data: MOCK_REGISTRY, error: null};
    },
  };
  const results = await classifyStage8WithRegistry({
    rows,
    catalogue: CATALOGUE,
    mode: 'short_circuit',
    registryDb,
    tier1Classify: (inputRows, wt) =>
      classifyStatementRowsTier1({
        rows: inputRows.map((r) => ({description: r.rawNarration, direction: r.direction, amount: r.amount, payment_rail: r.paymentRail ?? null})),
        workspaceType: wt,
        categories: TIER1_CATS,
      }),
    llmClassify: async (remaining) => {
      llmReceived = remaining;
      return remaining.map((_, i) => ({index: i, category: 'Transfers', categorySlug: 'transfers', title: 'LLM', counterparty: null, kind: 'transfer', isP2p: false, confidence: 0.7, model: 'test-llm'}));
    },
    diagnostic: (d) => {
      diag = d;
    },
  });
  assert.equal(results.length, 3);
  assert.equal(llmReceived.length, 1);
  assert.equal(diag.mode, 'short_circuit');
  assert.equal(diag.tier1_hits, 1);
  assert.equal(diag.registry_hits, 1);
  assert.equal(diag.llm_rows, 1);
});

test('Phase 2: grounded_ai attaches nse_sme, amfi_mf, curated_nbfc_in, and curated_descriptor hints cleanly', async () => {
  const phase2Registry = [
    {
      alias_norm: 'sample sme tech',
      display_name: 'Sample SME Tech Limited',
      match_mode: 'exact',
      direction: 'cr',
      country_code: 'IN',
      region: 'APAC',
      personal_category: 'Dividends & Returns',
      ca_category: 'Dividends & Returns',
      source: 'nse_sme',
      confidence: 0.96,
      location_count: 1,
    },
    {
      alias_norm: 'inf179k01be2',
      display_name: 'Sample Nifty 50 Index Fund',
      match_mode: 'isin',
      direction: 'both',
      country_code: 'IN',
      region: 'APAC',
      personal_category: 'Investments',
      ca_category: 'Investments',
      source: 'amfi_mf',
      confidence: 0.99,
      location_count: 1,
    },
    {
      alias_norm: 'sample bluechip fund',
      display_name: 'Sample Bluechip Fund',
      match_mode: 'exact',
      direction: 'both',
      country_code: 'IN',
      region: 'APAC',
      personal_category: 'Investments',
      ca_category: 'Investments',
      source: 'amfi_mf',
      confidence: 0.95,
      location_count: 1,
    },
    {
      alias_norm: 'bajaj finance',
      display_name: 'Bajaj Finance',
      match_mode: 'exact',
      direction: 'dr',
      country_code: 'IN',
      region: 'APAC',
      personal_category: 'Shopping',
      ca_category: 'Shopping',
      source: 'overture_in',
      confidence: 0.95,
      location_count: 500,
    },
    {
      alias_norm: 'bajaj finance',
      display_name: 'Bajaj Finance',
      match_mode: 'exact',
      direction: 'dr',
      country_code: 'IN',
      region: 'APAC',
      personal_category: 'Loans & EMIs',
      ca_category: 'Loans & EMIs',
      source: 'curated_nbfc_in',
      confidence: 0.99,
      location_count: 1,
    },
    {
      alias_norm: 'tradetro',
      display_name: 'Tradetron',
      match_mode: 'exact',
      direction: 'dr',
      country_code: 'IN',
      region: 'APAC',
      personal_category: 'Software & SaaS',
      ca_category: 'Software & SaaS',
      source: 'curated_descriptor',
      confidence: 0.99,
      location_count: 1,
    },
    {
      alias_norm: 'tradetro',
      display_name: 'Tradetro Local',
      match_mode: 'exact',
      direction: 'dr',
      country_code: 'IN',
      region: 'APAC',
      personal_category: 'Shopping',
      ca_category: 'Shopping',
      source: 'overture_in',
      confidence: 0.85,
      location_count: 20,
    },
  ];

  let llmReceived = [];
  const rows = [
    {direction: 'credit', rawNarration: 'NACH/SAMPLE SME TECH/DIV2026', amount: 450, paymentRail: 'nach'},
    {direction: 'credit', rawNarration: 'NEFT/CR/9988/SAMPLE SME TECH/TRANSFER', amount: 1500, paymentRail: 'neft'},
    {direction: 'debit', rawNarration: 'UPI/DR/101/INF179K01BE2/INVEST', amount: 5000},
    {direction: 'debit', rawNarration: 'UPI/DR/102/SAMPLE BLUECHIP FUND/SIP', amount: 2500},
    {direction: 'debit', rawNarration: 'NEFT/DR/103/SAMPLE BLUECHIP FUND/PAYMENT', amount: 2500, paymentRail: 'neft'},
    {direction: 'debit', rawNarration: 'UPI/DR/104/BAJAJ FINANCE/EMI', amount: 4200},
    {direction: 'debit', rawNarration: 'UPI/DR/105/TRADETRO/PLAN', amount: 1200},
  ];

  await classifyStage8WithRegistry({
    rows,
    catalogue: CATALOGUE,
    mode: 'grounded_ai',
    registryDb: {async rpc() { return {data: phase2Registry, error: null}; }},
    llmClassify: async (allRows) => {
      llmReceived = allRows;
      return allRows.map((_, i) => ({index: i, category: 'Transfers', categorySlug: 'transfers', title: 'Mock', counterparty: null, kind: 'transfer', isP2p: false, confidence: 0.8, model: 'test-llm'}));
    },
  });

  // nse_sme allows NACH cr, blocks plain NEFT cr
  assert.equal(llmReceived[0].ref?.[0]?.s, 'nse_sme');
  assert.equal(llmReceived[0].ref?.[0]?.c, 'Dividends & Returns');
  assert.equal(llmReceived[1].ref, undefined);

  // amfi_mf allows INF ISIN & SIP cue, blocks plain NEFT without MF cue
  assert.equal(llmReceived[2].ref?.[0]?.s, 'amfi_mf');
  assert.equal(llmReceived[2].ref?.[0]?.m, 'isin');
  assert.equal(llmReceived[3].ref?.[0]?.s, 'amfi_mf');
  assert.equal(llmReceived[4].ref, undefined);

  // curated_nbfc_in & curated_descriptor outrank overture_in
  assert.equal(llmReceived[5].ref?.[0]?.s, 'curated_nbfc_in');
  assert.equal(llmReceived[5].ref?.[0]?.c, 'Loans & EMIs');
  assert.equal(llmReceived[6].ref?.[0]?.s, 'curated_descriptor');
  assert.equal(llmReceived[6].ref?.[0]?.n, 'Tradetron');
});
