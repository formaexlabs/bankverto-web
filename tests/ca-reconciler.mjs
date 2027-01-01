import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import {
  isolateCounterpartyAndLabel,
  extractDistinctBankReference,
  matchKnownMerchant,
} from '../lib/universal-narration-parser.ts';
import {resolveCategoryId} from '../lib/processing/category-resolver.ts';
import {isNseEquityAllowed} from '../lib/processing/merchant-registry.mjs';
import {
  pairStatementReversals,
  reconcileEntityConsistency,
  reconcileStatementClassifications,
} from '../lib/processing/statement-reconciler.mjs';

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

const classify = loadTier1Classifier();

const CATS = [
  {id: '1', name: 'Food & Dining', kind: 'expense'},
  {id: '2', name: 'Shopping', kind: 'expense'},
  {id: '3', name: 'Transport', kind: 'expense'},
  {id: '4', name: 'Subscriptions', kind: 'expense'},
  {id: '5', name: 'Software & SaaS', kind: 'expense'},
  {id: '6', name: 'Investments', kind: 'transfer'},
  {id: '7', name: 'Refunds & Reversals', kind: 'transfer'},
  {id: '8', name: 'Transfers', kind: 'transfer'},
  {id: '9', name: 'Fees & Charges', kind: 'expense'},
  {id: '10', name: 'Taxes & Government', kind: 'expense'},
  {id: '11', name: 'Cash & ATM', kind: 'expense'},
  {id: '12', name: 'Other', kind: 'expense'},
  {id: '13', name: 'Entertainment', kind: 'expense'},
];

test('pairStatementReversals handles exact reversal, partial IRCTC refund net diff, and party alignment', () => {
  const rows = [
    {direction: 'debit', amount: 500, rawNarration: 'UPI/DR/111222333444/HDFC SEC/HDFC/hdfcsec/01', counterparty: 'HDFC Sec', paymentRail: 'upi', category: 'Investments'},
    {direction: 'credit', amount: 500, rawNarration: 'UPI/REV/111222333444/SEC/HDFC/hdfcsec/01', counterparty: 'Sec', paymentRail: 'upi', category: 'Refunds & Reversals'},
    {direction: 'debit', amount: 1000, rawNarration: 'UPI/DR/222333444555/INDIAN/SBIN/bdpg2.i/01', counterparty: 'Indian', paymentRail: 'upi', category: 'Transport'},
    {direction: 'credit', amount: 880, rawNarration: 'UPI/REF/222333444555/IRCTC/SBIN/bdpg2.i/01', counterparty: 'IRCTC / Indian Railways', paymentRail: 'upi', category: 'Refunds & Reversals'},
    {direction: 'debit', amount: 300, rawNarration: 'UPI/DR/333444555666/MAGARI/HDFC/vyapar./01', counterparty: 'Magari', paymentRail: 'upi', category: 'Food & Dining'},
    {direction: 'credit', amount: 300, rawNarration: 'UPI/REV/333444555666/vyapar./Reversal', counterparty: 'UPI reversal credited', paymentRail: 'upi', category: 'Refunds & Reversals'},
  ];

  const out = pairStatementReversals(rows);
  assert.equal(out.reconciledPairs, 3);
  assert.equal(out.exactReversals, 2);
  assert.equal(out.partialRefunds, 1);

  assert.equal(out.rows[1].counterparty, 'HDFC Sec');
  assert.equal(out.rows[1].reconciliation.type, 'exact_reversal');
  assert.equal(out.rows[3].counterparty, 'IRCTC / Indian Railways');
  assert.equal(out.rows[3].reconciliation.type, 'partial_refund');
  assert.equal(out.rows[3].reconciliation.net_amount, 120);
  assert.equal(out.rows[5].counterparty, 'Magari');
  assert.equal(out.rows[5].title, 'UPI Refund From Magari');
});

test('reconcileEntityConsistency aligns MAGNET and SPORTS categories across non-reversal rows', () => {
  const rows = [
    {direction: 'debit', counterparty: 'MAGNET C', category: 'Food & Dining', confidence: 0.9},
    {direction: 'debit', counterparty: 'MAGNET C', category: 'Other', confidence: 0.5},
    {direction: 'debit', counterparty: 'SPORTS G', category: 'Shopping', confidence: 0.85},
    {direction: 'debit', counterparty: 'SPORTS G', category: 'Shopping', confidence: 0.9},
    {direction: 'debit', counterparty: 'SPORTS G', category: 'Entertainment', confidence: 0.6},
  ];
  const out = reconcileEntityConsistency(rows);
  assert.equal(out.entityCategoriesAligned, 2);
  assert.equal(out.rows[1].category, 'Food & Dining');
  assert.equal(out.rows[4].category, 'Shopping');

  // Conflicting narration cues (loan/EMI vs standard purchase) must stay separate
  const mixed = reconcileEntityConsistency([
    {direction: 'debit', counterparty: 'Sample Bank', category: 'Loans & EMIs', confidence: 0.9, rawNarration: 'EMI DEBIT SAMPLE BANK'},
    {direction: 'debit', counterparty: 'Sample Bank', category: 'Fees & Charges', confidence: 0.85, rawNarration: 'SMS CHRG SAMPLE BANK'},
  ]);
  assert.equal(mixed.entityCategoriesAligned, 0);
});

test('rail-label guard rewrites UPI Card Payment To and credit UPI Refund To, flags ca_review_reason', () => {
  const rows = [
    {direction: 'debit', amount: 250, paymentRail: 'upi', title: 'Card Payment To Sample Store', counterparty: 'Sample Store', category: 'Shopping', rawNarration: 'UPI/DR/123/SAMPLE STORE'},
    {direction: 'credit', amount: 150, paymentRail: 'upi', title: 'UPI Refund To Sample Store', counterparty: 'Sample Store', category: 'Refunds & Reversals', rawNarration: 'UPI/REV/999888777111/SAMPLE STORE'},
    {direction: 'debit', amount: 8500, paymentRail: 'upi', title: 'UPI Payment To Shop', counterparty: '', category: 'Other', rawNarration: 'UPI/DR/444/vyapar.123@hdfc'},
  ];
  const {rows: out, telemetry} = reconcileStatementClassifications(rows);
  assert.equal(out[0].title, 'UPI Payment To Sample Store');
  assert.equal(out[1].title, 'UPI Refund From Sample Store');
  assert.equal(out[1].ca_review_reason, 'unmatched_reversal');
  assert.equal(out[2].ca_review_reason, 'high_value_aggregator_only');
  assert.equal(telemetry.rail_label_fixes, 2);
  assert.equal(telemetry.review_flagged_rows, 2);

  // Guard must NOT rewrite arbitrary "From" substrings like "Withdrawal From ATM"
  const {rows: guardRows} = reconcileStatementClassifications([
    {direction: 'debit', amount: 1000, paymentRail: 'atm', title: 'Withdrawal From ATM', counterparty: 'ATM', category: 'Cash & ATM', rawNarration: 'ATM WDL'},
    {direction: 'debit', amount: 1000, paymentRail: 'imps', title: 'IMPS Transfer From Acme Corp', counterparty: 'Acme Corp', category: 'Transfers', rawNarration: 'IMPS/DR/123/ACME'},
  ]);
  assert.equal(guardRows[0].title, 'Withdrawal From ATM');
  assert.equal(guardRows[1].title, 'IMPS Transfer To Acme Corp');
});

test('round-2 universal parser stems, refs, rails, and noise stripping', () => {
  const blk = isolateCounterpartyAndLabel('BLKIFT/10012026OXY/OnscreenPayment/INTERNAL', 'debit');
  assert.equal(blk.rail, 'internet_banking');
  assert.ok(!/onscreenpayment|oxy/i.test(blk.transactionLabel));

  const fin = isolateCounterpartyAndLabel('FIN_IFT/123456/ACCOUNT', 'debit');
  assert.equal(fin.rail, 'internet_banking');

  const bp = isolateCounterpartyAndLabel('BILLPAY/RECH/AIRTEL/99887766', 'debit');
  assert.equal(bp.rail, 'bbps');
  assert.ok(!/\brech\b/i.test(bp.transactionLabel));

  const imps = isolateCounterpartyAndLabel('IMPS-OPM/123456789012/SAMPLE LOGISTICS', 'debit');
  assert.equal(imps.rail, 'imps');
  assert.ok(!/\bopm\b/i.test(imps.transactionLabel));

  const lite = isolateCounterpartyAndLabel('UPI LITE/REFUND/123456789012', 'credit');
  assert.equal(lite.rail, 'upi');
  assert.equal(lite.transactionLabel, 'UPI Lite Refund');

  assert.equal(matchKnownMerchant('IDFC FIRST BANK').display, 'IDFC First Bank');
  assert.equal(matchKnownMerchant('HDFC SEC').display, 'HDFC Securities');
  assert.equal(matchKnownMerchant('RAISE SE').display, 'Raise Securities');
  assert.equal(matchKnownMerchant('TRADETRO').display, 'Tradetron');
  assert.equal(matchKnownMerchant('HENNES N').display, 'H&M');
  assert.equal(matchKnownMerchant('APPLE SE').display, 'Apple Media Services');
  assert.equal(matchKnownMerchant('Bharat P pinelab').category, 'Transport');
  assert.equal(matchKnownMerchant('INDIAN O').category, 'Transport');
  assert.equal(matchKnownMerchant('zee5@pt ').display, 'Zee5');
  assert.equal(matchKnownMerchant('SAMVARDHANA MOTHERSO').display, 'Samvardhana Motherson');

  // Date-only 8-digit BLKIFT token must NOT become a colliding bank reference
  assert.equal(extractDistinctBankReference('BLKIFT/10012026/OnscreenPayment/INTERNAL'), null);
  assert.equal(extractDistinctBankReference('BLKIFT/10092026OXY/INTERNAL'), '10092026OXY');
  assert.ok(extractDistinctBankReference('POS-VISA/987654/RETAIL'));
  assert.ok(extractDistinctBankReference('REF/POS-VISA/987654/RETAIL'));

  // Regression checks for truncated stems & NEFT numeric skip
  assert.equal(isolateCounterpartyAndLabel('NEFT/12345/IDFC FIRST BANK/REFUND PAYMENTS', 'credit').merchantName, 'IDFC First Bank');
  assert.equal(isolateCounterpartyAndLabel('UPI/DR/123/Bharat P/pinelab/UPI', 'debit').merchantName, 'Bharat Petroleum');
  assert.equal(isolateCounterpartyAndLabel('UPI/DR/123/INDIAN O/UPI', 'debit').merchantName, 'Indian Oil');
  assert.notEqual(isolateCounterpartyAndLabel('Ecom/12345/IndiaIdeas/PINEL ABS/MUM', 'debit').merchantName, 'Pinel Abs');
});

test('nse_equity NACH gate allows credit without DIV cue while blocking NEFT credit', () => {
  const entry = {source: 'nse_equity', match_mode: 'exact', alias_norm: 'sample corp'};
  assert.equal(isNseEquityAllowed(entry, {direction: 'credit', payment_rail: 'nach', description: 'NACH/CR/SAMPLE CORP'}), true);
  assert.equal(isNseEquityAllowed(entry, {direction: 'credit', payment_rail: 'neft', description: 'NEFT/CR/SAMPLE CORP/TRANSFER'}), false);
});

test('Tier 1 micro-value penny-drop vs broker residue, IndiaIdeas guard, UPI Lite refund, fees/taxes/ATM', () => {
  const res = classify({
    rows: [
      {description: 'IMPS/CR/123456789012/DECFIN/VERIF', direction: 'credit', amount: 0.01},
      {description: 'NEFT/CR/123456789012/ZERODHA/DSCNB', direction: 'credit', amount: 0.36},
      {description: 'UPI/DR/123456789012/INDIAIDEAS/PAY', direction: 'debit', amount: 500},
      {description: 'UPI LITE/REFUND/123456789012', direction: 'credit', amount: 150},
      {description: 'CDSL DP CHRG Q1', direction: 'debit', amount: 25},
      {description: 'GST CHALLAN PMT06', direction: 'debit', amount: 1000},
      {description: 'ATM WDL 1234 MUMBAI', direction: 'debit', amount: 2000},
    ],
    workspaceType: 'personal',
    categories: CATS,
  });

  assert.equal(res[0].categoryName, 'Other');
  assert.equal(res[1].categoryName, 'Investments');
  assert.notEqual(res[2].categoryName, 'Subscriptions');
  assert.notEqual(res[2].categoryName, 'Software & SaaS');
  assert.equal(res[3].categoryName, 'Refunds & Reversals');
  assert.equal(res[4].categoryName, 'Fees & Charges');
  assert.equal(res[5].categoryName, 'Taxes & Government');
  assert.equal(res[6].categoryName, 'Cash & ATM');
});

test('QA Round 3: space-split POS-VISA CANCELLED pairing, UPI/CREDIT ADJUSTMENT naming, Pvr Limi, FIN_IFT rail, UPI label guard', () => {
  // Space-split 6+6 digit card trace code recovery
  assert.equal(extractDistinctBankReference('POS-VISA/626214 466990/SAMPLE STORE-CANCELLED'), '626214466990');
  assert.equal(extractDistinctBankReference('POS-VISA/626214466990/SAMPLE STORE'), '626214466990');

  const rows = [
    // Space-split POS-VISA debit & CANCELLED reversal
    {direction: 'debit', amount: 1200, rawNarration: 'POS-VISA/626214 466990/SAMPLE STORE', counterparty: 'Sample Store', paymentRail: 'card', category: 'Shopping', title: 'Card Payment To Sample Store'},
    {direction: 'credit', amount: 1200, rawNarration: 'POS-VISA/626214 466990/SAMPLE STORE-CANCELLED', counterparty: 'Card Merchant', paymentRail: 'card', category: 'Refunds & Reversals', title: 'Card Refund From Card Merchant'},
    // UPI/CREDIT ADJUSTMENT paired by UTR
    {direction: 'debit', amount: 450, rawNarration: 'UPI/DR/444555666777/ALPHA MART/HDFC/alpha/UPI', counterparty: 'Alpha Mart', paymentRail: 'upi', category: 'Groceries', title: 'UPI Payment To Alpha Mart'},
    {direction: 'credit', amount: 450, rawNarration: 'UPI/CREDIT ADJUSTMENT/444555666777/HDFC/ADJ', counterparty: 'UPI Credit Adjustment', paymentRail: 'upi', category: 'Refunds & Reversals', title: 'UPI Credit Adjustment'},
    // Magari Vyapar. reversal
    {direction: 'debit', amount: 300, rawNarration: 'UPI/DR/555666777888/MAGARI/HDFC/vyapar./01', counterparty: 'Magari', paymentRail: 'upi', category: 'Food & Dining', title: 'UPI Payment To Magari'},
    {direction: 'credit', amount: 300, rawNarration: 'UPI/REV/555666777888/MAGARI/Vyapar./Reversal', counterparty: 'UPI reversal credited', paymentRail: 'upi', category: 'Refunds & Reversals', title: 'UPI reversal credited'},
    // Pvr Limi -> Pvr Limited alignment
    {direction: 'debit', amount: 600, rawNarration: 'UPI/DR/666777888999/PVR LIMI/UTIB/pvr/UPI', counterparty: 'Pvr Limi', paymentRail: 'upi', category: 'Entertainment', title: 'UPI Payment To Pvr Limi'},
    {direction: 'credit', amount: 600, rawNarration: 'UPI/REV/666777888999/PVR LIMITED/UTIB/pvr/REV', counterparty: 'Pvr Limited', paymentRail: 'upi', category: 'Refunds & Reversals', title: 'UPI Refund From Pvr Limited'},
    // UPI rail with "Card Payment To" label -> must rewrite to "UPI Payment To" and count rail_label_fixes
    {direction: 'debit', amount: 250, rawNarration: 'UPI/DR/777888999000/DEMO MERCH/AIRP/demo/Pay Via Razorpay', counterparty: 'Demo Merch', paymentRail: 'upi', category: 'Shopping', title: 'Card Payment To Demo Merch'},
    // FIN_IFT row that arrived with rail='other' -> normalized to internet_banking
    {direction: 'debit', amount: 5000, rawNarration: 'FIN_IFT/123456/ACCOUNT', counterparty: 'Internal Account', paymentRail: 'other', category: 'Transfers', title: 'Internal Bank Transfer To Internal Account'},
  ];

  const {rows: out, telemetry} = reconcileStatementClassifications(rows);

  assert.equal(telemetry.reconciled_pairs, 4);
  assert.equal(telemetry.exact_reversals, 4);
  assert.ok(telemetry.rail_label_fixes >= 2);

  assert.equal(out[1].reconciliation.type, 'exact_reversal');
  assert.equal(out[1].counterparty, 'Sample Store');
  assert.equal(out[1].title, 'Card Refund From Sample Store');

  assert.equal(out[3].reconciliation.type, 'exact_reversal');
  assert.equal(out[3].counterparty, 'Alpha Mart');
  assert.equal(out[3].title, 'UPI Credit Adjustment From Alpha Mart');

  assert.equal(out[5].counterparty, 'Magari');
  assert.equal(out[5].title, 'UPI Refund From Magari');

  assert.equal(out[6].counterparty, 'Pvr Limited');
  assert.equal(out[7].counterparty, 'Pvr Limited');

  assert.equal(out[8].title, 'UPI Payment To Demo Merch');
  assert.equal(out[9].paymentRail, 'internet_banking');
});

test('QA Round 4: intra-statement truncated IFT name completion ignores honorifics and keeps SPORTS G untouched', () => {
  const rows = [
    {
      direction: 'debit',
      amount: 2500,
      rawNarration: 'IFT/1001/Mr. First Middle J/Account',
      counterparty: 'Mr. First Middle J',
      merchant_name: 'Mr. First Middle J',
      paymentRail: 'internet_banking',
      category: 'Transfers',
      title: 'Internal Bank Transfer To Mr. First Middle J',
    },
    {
      direction: 'credit',
      amount: 2500,
      rawNarration: 'BLKIFT/1002/First Middle Jain/Account',
      counterparty: 'First Middle Jain',
      merchant_name: 'First Middle Jain',
      paymentRail: 'internet_banking',
      category: 'Transfers',
      title: 'Internal Bank Transfer From First Middle Jain',
    },
    // Ambiguous truncated IFT with TWO full matches must stay unexpanded
    {
      direction: 'debit',
      amount: 1000,
      rawNarration: 'IFT/1003/Alpha Beta K/Account',
      counterparty: 'Alpha Beta K',
      merchant_name: 'Alpha Beta K',
      paymentRail: 'internet_banking',
      category: 'Transfers',
      title: 'Internal Bank Transfer To Alpha Beta K',
    },
    {
      direction: 'credit',
      amount: 1000,
      rawNarration: 'IFT/1004/Alpha Beta Kumar/Account',
      counterparty: 'Alpha Beta Kumar',
      merchant_name: 'Alpha Beta Kumar',
      paymentRail: 'internet_banking',
      category: 'Transfers',
      title: 'Internal Bank Transfer From Alpha Beta Kumar',
    },
    {
      direction: 'credit',
      amount: 1000,
      rawNarration: 'IFT/1005/Alpha Beta Kapoor/Account',
      counterparty: 'Alpha Beta Kapoor',
      merchant_name: 'Alpha Beta Kapoor',
      paymentRail: 'internet_banking',
      category: 'Transfers',
      title: 'Internal Bank Transfer From Alpha Beta Kapoor',
    },
    // Non-IFT merchant SPORTS G must keep G untouched even when SPORTS GEAR exists
    {
      direction: 'debit',
      amount: 450,
      rawNarration: 'UPI/DR/123456789012/SPORTS G/YESB/bharatp/Pay To',
      counterparty: 'SPORTS G',
      merchant_name: 'SPORTS G',
      paymentRail: 'upi',
      category: 'Shopping',
      title: 'UPI Payment To SPORTS G',
    },
    {
      direction: 'debit',
      amount: 900,
      rawNarration: 'UPI/DR/123456789013/SPORTS GEAR/YESB/sports/Pay To',
      counterparty: 'SPORTS GEAR',
      merchant_name: 'SPORTS GEAR',
      paymentRail: 'upi',
      category: 'Shopping',
      title: 'UPI Payment To SPORTS GEAR',
    },
  ];

  const {rows: out, telemetry} = reconcileStatementClassifications(rows);

  assert.equal(out[0].counterparty, 'First Middle Jain');
  assert.equal(out[0].merchant_name, 'First Middle Jain');
  assert.equal(out[0].title, 'Internal Bank Transfer To First Middle Jain');
  assert.equal(out[2].counterparty, 'Alpha Beta K');
  assert.equal(out[5].counterparty, 'SPORTS G');
  assert.equal(out[5].title, 'UPI Payment To SPORTS G');
  assert.ok(telemetry.party_names_aligned >= 1);
});
