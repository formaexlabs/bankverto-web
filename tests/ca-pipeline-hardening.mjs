import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import {isolateCounterpartyAndLabel} from '../lib/universal-narration-parser.ts';
import {transactionMeaning} from '../lib/transaction-meaning.ts';
import {resolveCategoryName, resolveCategoryId, FULL_CANONICAL_CATEGORIES} from '../lib/processing/category-resolver.ts';
import {reconcileAndAuditStatementRows} from '../lib/processing/ledger-reconciliation.ts';

const require = createRequire(import.meta.url);

function loadTier1Classifier() {
  const source = readFileSync(new URL('../lib/processing/tier1-classifier.ts', import.meta.url), 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true},
  }).outputText;
  const mod = {exports: {}};
  const parserExports = ts.transpileModule(
    readFileSync(new URL('../lib/universal-narration-parser.ts', import.meta.url), 'utf8'),
    {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true}},
  ).outputText;
  const parserMod = {exports: {}};
  vm.runInNewContext(parserExports, {
    module: parserMod,
    exports: parserMod.exports,
    require: (id) => {
      if (id === './transaction-intelligence.mjs') return require('../lib/transaction-intelligence.mjs');
      return require(id);
    },
    console,
    process,
    Buffer,
    URL,
  });
  const resolverExports = ts.transpileModule(
    readFileSync(new URL('../lib/processing/category-resolver.ts', import.meta.url), 'utf8'),
    {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true}},
  ).outputText;
  const resolverMod = {exports: {}};
  vm.runInNewContext(resolverExports, {
    module: resolverMod,
    exports: resolverMod.exports,
    require: (id) => {
      if (id === '../transaction-intelligence.mjs') return require('../lib/transaction-intelligence.mjs');
      if (id === '../semantic-enrichment.mjs') return require('../lib/semantic-enrichment.mjs');
      return require(id);
    },
    console,
    process,
    Buffer,
    URL,
  });
  vm.runInNewContext(transpiled, {
    module: mod,
    exports: mod.exports,
    require: (id) => {
      if (id === '../universal-narration-parser') return parserMod.exports;
      if (id === './category-resolver') return resolverMod.exports;
      return require(id);
    },
    console,
    process,
    Buffer,
    URL,
  });
  return mod.exports;
}

const {classifyStatementRowsTier1} = loadTier1Classifier();

test('CA-grade counterparty isolation & directional labels across Indian banks & rails', () => {
  const hdfcUpi = isolateCounterpartyAndLabel('UPI/DR/421987654321/ACME LOGISTICS PVT LTD/HDFC0000123/acme@okhdfcbank/P2M', 'debit');
  assert.equal(hdfcUpi.counterparty, 'Acme Logistics Pvt Ltd');
  assert.equal(hdfcUpi.transactionLabel, 'UPI Payment To Acme Logistics Pvt Ltd');

  const sbiUpiCr = isolateCounterpartyAndLabel('BY TRANSFER-UPI/CR/401234567890/SHARMA TRADERS/SBIN/sharmatraders@oksbi', 'credit');
  assert.equal(sbiUpiCr.counterparty, 'Sharma Traders');
  assert.equal(sbiUpiCr.transactionLabel, 'UPI Payment From Sharma Traders');

  const neftOut = isolateCounterpartyAndLabel('NEFT DR-SBIN0001234-BHARAT PACKAGING INDUSTRIES-N123456789012345', 'debit');
  assert.equal(neftOut.transactionLabel, 'NEFT Transfer To Bharat Packaging Industries');

  const impsIn = isolateCounterpartyAndLabel('IMPS/CR/412345678901/KAVERI ASSOCIATES LLP/ICIC0000045', 'credit');
  assert.equal(impsIn.transactionLabel, 'IMPS Transfer From Kaveri Associates LLP');

  const rtgsOut = isolateCounterpartyAndLabel('RTGS/DR/UTIBR52026010100012345/APEX STEEL ENTERPRISES/UTIB0000100', 'debit');
  assert.equal(rtgsOut.transactionLabel, 'RTGS Transfer To Apex Steel Enterprises');

  const cardSpend = isolateCounterpartyAndLabel('POS 4321XXXX9876 SWIGGY BANGALORE 12-01-2026', 'debit');
  assert.equal(cardSpend.counterparty, 'Swiggy');
  assert.equal(cardSpend.transactionLabel, 'Card Payment To Swiggy');

  const cardRefund = isolateCounterpartyAndLabel('ECOM REFUND AMAZON SELLER SERVICES 402345123456', 'credit');
  assert.equal(cardRefund.counterparty, 'Amazon');
  assert.equal(cardRefund.transactionLabel, 'Card Refund From Amazon');

  const nachDebit = isolateCounterpartyAndLabel('NACH/DR/HDFC/BAJAJ FINANCE LTD/123456789012', 'debit');
  assert.equal(nachDebit.transactionLabel, 'Auto-Debit To Bajaj Finance Ltd');

  const nachCredit = isolateCounterpartyAndLabel('ACH CR/INDIAN CLEARING CORP/9876543210', 'credit');
  assert.equal(nachCredit.transactionLabel, 'NACH Credit From Indian Clearing Corp');

  const chqOut = isolateCounterpartyAndLabel('CHQ PAID TO SUNRISE HARDWARE TRADERS CHQ NO 451234', 'debit');
  assert.equal(chqOut.transactionLabel, 'Cheque Paid To Sunrise Hardware Traders');

  const atm = isolateCounterpartyAndLabel('ATM WDL NFS/HDFC ATM HSR LAYOUT/401234567890', 'debit');
  assert.equal(atm.transactionLabel, 'ATM Cash Withdrawal');

  const cashDep = isolateCounterpartyAndLabel('CASH DEPOSIT SELF AT MUMBAI FORT BRANCH', 'credit');
  assert.equal(cashDep.transactionLabel, 'Cash Deposit');

  const sweepIn = isolateCounterpartyAndLabel('NEFT - National Electronic Funds Transfer Sweep transfer from - Broken existing Term Deposit', 'credit');
  assert.equal(sweepIn.transactionLabel, 'Term Deposit Sweep From FD');

  const intCr = isolateCounterpartyAndLabel('INT.PD: 01-10-2026 TO 31-12-2026', 'credit');
  assert.equal(intCr.transactionLabel, 'Interest Credited');

  const smsFee = isolateCounterpartyAndLabel('SMS ALERT CHARGES FOR Q3', 'debit');
  assert.match(smsFee.transactionLabel, /^Bank Charges — /);

  const gstPay = isolateCounterpartyAndLabel('GST PMT CHALLAN CPIN 26012345678901', 'debit');
  assert.match(gstPay.transactionLabel, /^Tax \/ Statutory Payment — /);
});

test('transactionMeaning preserves Title Case of structured directional labels without mutating raw evidence', () => {
  const meaning = transactionMeaning({
    direction: 'debit',
    amount: 4500,
    merchant_raw: 'UPI/DR/421987654321/ACME LOGISTICS PVT LTD/HDFC0000123/acme@okhdfcbank',
    description: 'UPI/DR/421987654321/ACME LOGISTICS PVT LTD/HDFC0000123/acme@okhdfcbank',
    transaction_label: 'UPI Payment To Acme Logistics Pvt Ltd',
    category_source: 'deterministic',
  });
  assert.equal(meaning.title, 'UPI Payment To Acme Logistics Pvt Ltd');
});

test('Category resolver handles aliases, Tally groups, whitespace, and & normalization', () => {
  const categories = [
    ...FULL_CANONICAL_CATEGORIES,
    {id: 99, name: 'Other', kind: 'expense'},
  ].map((c, idx) => ({
    id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
    name: c.name,
    kind: c.kind,
    workspace_id: null,
  }));

  assert.equal(resolveCategoryName('taxes & statutory', 'debit', categories), 'Taxes & Government');
  assert.equal(resolveCategoryName('Duties & Taxes', 'debit', categories), 'Taxes & Government');
  assert.equal(resolveCategoryName('Indirect Expenses', 'debit', categories), 'Other');
  assert.equal(resolveCategoryName('Suspense A/c', 'debit', categories), 'Suspense / Party Ledger');
  assert.equal(resolveCategoryName('Food   &   Dining', 'debit', categories), 'Food & Dining');
  assert.equal(resolveCategoryName('food-and-dining', 'debit', categories), 'Food & Dining');
  assert.ok(resolveCategoryId('Office & Packaging Supplies', 'debit', categories));
});

test('Tier 1 classifier prioritizes rules/memory and covers statutory & Indian B2B suffixes', () => {
  const categories = FULL_CANONICAL_CATEGORIES.map((c, idx) => ({
    id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
    name: c.name,
    kind: c.kind,
    workspace_id: null,
  }));
  const byName = new Map(categories.map((c) => [c.name, c.id]));

  const rows = [
    {merchant_raw: 'UPI/DR/111111111111/CUSTOM VENDOR/custom@ybl', direction: 'debit', amount: '500.00'},
    {merchant_raw: 'GST CHALLAN CBDT TDS 281', direction: 'debit', amount: '12000.00'},
    {merchant_raw: 'NEFT/DR/123456789012/SRI BALAJI PHARMA/SBIN0001234', direction: 'debit', amount: '2450.00'},
    {merchant_raw: 'UPI/DR/222222222222/METRO HARDWARE AND ELECTRICALS/m@oksbi', direction: 'debit', amount: '1850.00'},
    {merchant_raw: 'NEFT/DR/333333333333/ZENITH PACKAGING PRINTERS/HDFC0001111', direction: 'debit', amount: '4200.00'},
    {merchant_raw: 'IMPS/DR/444444444444/KAVYA ASSOCIATES/ICIC0002222', direction: 'debit', amount: '15000.00'},
    {merchant_raw: 'NEFT/DR/555555555555/VANGUARD ENTERPRISES/UTIB0003333', direction: 'debit', amount: '9000.00'},
    {merchant_raw: 'UPI/DR/666666666666/RAMESH KUMAR/ramesh@okicici', direction: 'debit', amount: '800.00'},
  ];

  const classified = classifyStatementRowsTier1({
    rows,
    workspaceType: 'ca',
    categories,
    caRules: [
      {id: 'r1', name: 'Custom Override', pattern: 'custom vendor', merchant_name: 'Custom Vendor Co', category_id: byName.get('Subscriptions'), enabled: true},
    ],
  });

  assert.equal(classified[0].categoryId, byName.get('Subscriptions'));
  assert.equal(classified[0].merchantName, 'Custom Vendor Co');
  assert.equal(classified[0].categorySource, 'rule');
  assert.equal(classified[1].categoryId, byName.get('Taxes & Government'));
  assert.equal(classified[2].categoryId, byName.get('Healthcare'));
  assert.equal(classified[3].categoryId, byName.get('Home & Maintenance'));
  assert.equal(classified[4].categoryId, byName.get('Office & Packaging Supplies'));
  assert.equal(classified[5].categoryId, byName.get('Professional Services'));
  assert.equal(classified[6].categoryId, byName.get('Business Purchases'));
  assert.equal(classified[7].categoryId, null);
  assert.equal(classified[7].looksLikePerson, true);
});

test('Multi-line stitching & math guardrails merge orphan sweep continuations and resolve context-backed fields', () => {
  const result = reconcileAndAuditStatementRows({
    headerText: 'Statement Period: 01/04/2025 to 31/03/2026',
    openingBalance: '10000.00',
    closingBalance: '34500.00',
    rows: [
      {
        statement_sequence: 1,
        page: 1,
        transaction_date: '15/04',
        description: 'UPI/DR/401234567890/ZOMATO/zomato@okaxis',
        direction: 'debit',
        amount: '500.00',
        running_balance: '9500.00',
      },
      {
        statement_sequence: 2,
        page: 4,
        transaction_date: '2025-04-20',
        description: 'FD CLOSURE PROCEEDS',
        direction: null,
        amount: '25000.00',
        running_balance: '34500.00',
      },
      {
        statement_sequence: 3,
        page: 4,
        transaction_date: null,
        description: 'NEFT - National Electronic Funds Transfer Sweep transfer from - Broken existing Term Deposit',
        direction: null,
        amount: null,
        running_balance: null,
      },
    ],
  });

  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].transaction_date, '2025-04-15');
  assert.equal(result.rows[1].direction, 'credit');
  assert.match(result.rows[1].description, /Broken existing Term Deposit/);
  assert.equal(result.audit.reconciled, true);
  assert.equal(result.audit.netChangeCheck, 'matched');
  assert.equal(result.rows[0].review_required, false);
  assert.equal(result.rows[1].review_required, false);
});

test('Tier 1 classifies Indian brokerage, EMI, savings interest, NACH dividend, UPI Lite and skips negative lookalikes', () => {
  const categories = FULL_CANONICAL_CATEGORIES.map((c, i) => ({
    id: `cat-${i}`,
    name: c.name,
    kind: c.kind,
    workspace_id: null,
  }));
  const rows = [
    { statement_sequence: 1, merchant_raw: 'UPI/LiteLoad/123456789012/TopUp', direction: 'debit', amount: '500.00' },
    { statement_sequence: 2, merchant_raw: 'UPI/DR/123456789012/mStockic/HDFC/Merchant', direction: 'debit', amount: '1000.00' },
    { statement_sequence: 3, merchant_raw: 'UPI/DR/123456789012/Fyers Se/ICIC/Margin', direction: 'debit', amount: '2000.00' },
    { statement_sequence: 4, merchant_raw: 'IMPS/123456789012/FYERSSECURIT IES/HDFC0000123/Fund', direction: 'debit', amount: '5000.00' },
    { statement_sequence: 5, merchant_raw: 'UPI/DR/123456789012/Tradetron/YESB/Algo', direction: 'debit', amount: '300.00' },
    { statement_sequence: 6, merchant_raw: 'UPI/DR/123456789012/Bookmysh/AXIS/Tickets', direction: 'debit', amount: '450.00' },
    { statement_sequence: 7, merchant_raw: 'POS-VISA/GOOGLEPLAY/MUMBAI/1234', direction: 'debit', amount: '199.00' },
    { statement_sequence: 8, merchant_raw: 'UPI/DR/123456789012/APPLE ME/HDFC/Plan', direction: 'debit', amount: '99.00' },
    { statement_sequence: 9, merchant_raw: 'MONTHLY SAVINGS INTEREST CREDIT', direction: 'credit', amount: '124.50' },
    { statement_sequence: 10, merchant_raw: 'EMI DEBIT 154716943', direction: 'debit', amount: '4520.00' },
    { statement_sequence: 11, merchant_raw: 'NACH/CR/ACME LTD/DIVIDEND 2026', direction: 'credit', amount: '750.00' },
    { statement_sequence: 12, merchant_raw: 'UPI/CR/123456789012/GOOGLE INDIA DI/Reward', direction: 'credit', amount: '15.00' },
    { statement_sequence: 13, merchant_raw: 'UPI/DR/123456789012/PINEAPPLE JUICE/Snack', direction: 'debit', amount: '80.00' },
    { statement_sequence: 14, merchant_raw: 'INTERNAL TRANSFER TO SAVINGS', direction: 'credit', amount: '1000.00' },
    { statement_sequence: 15, merchant_raw: 'NACH/UNKNOWN CORP/123456', direction: 'debit', amount: '600.00' },
  ];
  const results = classifyStatementRowsTier1({
    rows,
    workspaceType: 'personal',
    categories,
  });
  const got = results.map((r) => r.categoryName);
  assert.deepEqual(got, [
    'Transfers',
    'Investments',
    'Investments',
    'Investments',
    'Investments',
    'Entertainment',
    'Subscriptions',
    'Subscriptions',
    'Interest Income',
    'Loans & EMIs',
    'Dividends & Returns',
    'Refunds & Reversals',
    null,
    'Transfers',
    null,
  ]);
});
