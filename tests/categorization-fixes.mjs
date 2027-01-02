import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import {isolateCounterpartyAndLabel, matchKnownMerchant} from '../lib/universal-narration-parser.ts';
import {transactionMeaning} from '../lib/transaction-meaning.ts';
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
    require: (id) => {
      if (id === './transaction-intelligence.mjs') return require('../lib/transaction-intelligence.mjs');
      return require(id);
    },
  });

  const source = readFileSync(new URL('../lib/processing/tier1-classifier.ts', import.meta.url), 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true},
  }).outputText;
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

const CATEGORIES = [
  {id: 'c-groc', name: 'Groceries', kind: 'expense'},
  {id: 'c-food', name: 'Food & Dining', kind: 'expense'},
  {id: 'c-shop', name: 'Shopping', kind: 'expense'},
  {id: 'c-tran', name: 'Transport', kind: 'expense'},
  {id: 'c-util', name: 'Utilities', kind: 'expense'},
  {id: 'c-sub', name: 'Subscriptions', kind: 'expense'},
  {id: 'c-saas', name: 'Software & SaaS', kind: 'expense'},
  {id: 'c-inv', name: 'Investments', kind: 'transfer'},
  {id: 'c-div', name: 'Dividends & Returns', kind: 'income'},
  {id: 'c-int', name: 'Interest Income', kind: 'income'},
  {id: 'c-ref', name: 'Refunds & Reversals', kind: 'transfer'},
  {id: 'c-trf', name: 'Transfers', kind: 'transfer'},
  {id: 'c-loan', name: 'Loans & EMIs', kind: 'expense'},
  {id: 'c-bp', name: 'Business Purchases', kind: 'expense'},
  {id: 'c-fee', name: 'Fees & Charges', kind: 'expense'},
  {id: 'c-oth', name: 'Other', kind: 'expense'},
];

test('(a) BLKIFT never matches Blinkit and parses as internal bank transfer', () => {
  const iso = isolateCounterpartyAndLabel('BLKIFT/10012026/INTERNAL', 'credit');
  assert.equal(iso.rail, 'internet_banking');
  assert.ok(!/blinkit/i.test(iso.transactionLabel));
  assert.ok(!/^blkift/i.test(iso.transactionLabel));

  const [res] = classifyStatementRowsTier1({
    rows: [{description: 'BLKIFT/10012026/INTERNAL', direction: 'credit', amount: 5000}],
    workspaceType: 'personal',
    categories: CATEGORIES,
  });
  assert.equal(res.categoryName, 'Transfers');
  assert.notEqual(res.categoryName, 'Refunds & Reversals');

  const [debitRes] = classifyStatementRowsTier1({
    rows: [{description: 'BLKIFT/10012026/INTERNAL', direction: 'debit', amount: 1000}],
    workspaceType: 'personal',
    categories: CATEGORIES,
  });
  assert.equal(debitRes.paymentRail, 'internet_banking');
  assert.equal(debitRes.categoryName, 'Transfers');
});

test('(b) POS-VISA, REF/POS-VISA, IFT, FIN_IFT, and BILLPAY rails parse cleanly', () => {
  const pos = isolateCounterpartyAndLabel('POS-VISA/123456/SAMPLE RETAIL MUM', 'debit');
  assert.equal(pos.rail, 'card');
  assert.ok(!/^pos-visa/i.test(pos.transactionLabel));

  const refPos = isolateCounterpartyAndLabel('REF/POS-VISA/123456/SAMPLE RETAIL MUM', 'credit');
  assert.equal(refPos.rail, 'card');
  assert.match(refPos.transactionLabel, /^Card Refund From /);

  const [refPosRes, plainPosRes] = classifyStatementRowsTier1({
    rows: [
      {description: 'REF/POS-VISA/123456/SAMPLE RETAIL', direction: 'credit', amount: 500},
      {description: 'POS-VISA/123456/SAMPLE RETAIL', direction: 'debit', amount: 500},
    ],
    workspaceType: 'personal',
    categories: CATEGORIES,
  });
  assert.equal(refPosRes.paymentRail, 'card');
  assert.equal(refPosRes.categoryName, 'Refunds & Reversals');
  assert.equal(plainPosRes.paymentRail, 'card');
  assert.notEqual(plainPosRes.categoryName, 'Refunds & Reversals');

  const ift = isolateCounterpartyAndLabel('IFT/999000111/OWN ACCOUNT', 'debit');
  assert.equal(ift.rail, 'internet_banking');
  assert.ok(!/^ift\//i.test(ift.transactionLabel));

  const billpay = isolateCounterpartyAndLabel('BILLPAY/112233/BESCOM ELECTRICITY', 'debit');
  assert.equal(billpay.rail, 'bbps');
  assert.match(billpay.transactionLabel, /^Bill Payment To /);
});

test('(c) UPI/REV preserves real broker token and uses UPI Refund From', () => {
  const iso = isolateCounterpartyAndLabel('UPI/REV/999888777666/ZERODHA/HDFC/zerodhabro/001', 'credit');
  assert.equal(iso.rail, 'upi');
  assert.equal(iso.merchantName, 'Zerodha');
  assert.equal(iso.transactionLabel, 'UPI Refund From Zerodha');
  assert.ok(!/Card Refund/i.test(iso.transactionLabel));

  const [res] = classifyStatementRowsTier1({
    rows: [{description: 'UPI/REV/999888777666/ZERODHA/HDFC/zerodhabro/001', direction: 'credit', amount: 1000}],
    workspaceType: 'personal',
    categories: CATEGORIES,
  });
  assert.equal(res.categoryName, 'Refunds & Reversals');
});

test('(d) ECOM/<id>/<aggregator>/<merchant> skips numeric ID and aggregator segment', () => {
  const iso = isolateCounterpartyAndLabel('ECOM/123456789/RAZORPAY/AMAZON INDIA/MUM', 'debit');
  assert.equal(iso.rail, 'card');
  assert.equal(iso.merchantName, 'Amazon');
});

test('(e) NACH dividend, IDfy, FIN_IFT EMI, QR aggregators, and Indian/SaaS brands', () => {
  const nachDiv = isolateCounterpartyAndLabel('NACH/CR/ACMECORP/INE999A01012/INT DIV', 'credit');
  assert.equal(nachDiv.rail, 'nach');
  assert.match(nachDiv.transactionLabel, /^NACH Dividend Credit From /);

  const nachMeaning = transactionMeaning({
    merchant_raw: 'NACH/CR/ACMECORP/INE999A01012/INT DIV',
    direction: 'credit',
    payment_rail: 'nach',
  });
  assert.ok(!/auto-debit/i.test(nachMeaning));

  const results = classifyStatementRowsTier1({
    rows: [
      {description: 'NACH/CR/ACMECORP/INE999A01012/INT DIV', direction: 'credit', amount: 250},
      {description: 'IMPS/CR/123456789012/IDFY/PENNY DROP', direction: 'credit', amount: 1},
      {description: 'FIN_IFT/12345/EMI DEBIT LN009988', direction: 'credit', amount: 3000},
      {description: 'UPI/DR/111222333444/SHOP/HDFC/vyapar.123@hdfcbank/UPI', direction: 'debit', amount: 450},
      {description: 'UPI/DR/111222333444/RAISE.R/HDFC/raise.r@axisbank/UPI', direction: 'debit', amount: 2000},
      {description: 'POS-VISA/1234/BPCL PINELAB MUM', direction: 'debit', amount: 1200},
      {description: 'UPI/DR/111222333444/IRCTC/SBIN/bdpg2.i@sbi/UPI', direction: 'debit', amount: 750},
    ],
    workspaceType: 'personal',
    categories: CATEGORIES,
  });

  assert.equal(results[0].categoryName, 'Dividends & Returns');
  assert.equal(results[1].categoryName, 'Other');
  assert.equal(results[2].categoryName, 'Loans & EMIs');
  assert.notEqual(results[3].categoryName, 'Software & SaaS');
  assert.notEqual(results[3].categoryName, 'Business Purchases');
  assert.equal(results[4].categoryName, 'Investments');
  assert.equal(results[5].categoryName, 'Transport');
  assert.equal(results[6].categoryName, 'Transport');

  assert.equal(matchKnownMerchant('TRAE AI').category, 'Software & SaaS');
  assert.equal(matchKnownMerchant('LOVABLE DEV').category, 'Software & SaaS');
  assert.equal(matchKnownMerchant('BLUE DAR EXPRESS').display, 'Blue Dart');
  assert.equal(matchKnownMerchant('GOOGLE CLOUD').category, 'Software & SaaS');
});

test('(f) QA Round 3: bharatp negative vs Bharat P positive, IndiaIdeas->Transfers, UPI label guard, NACH equities, FIN_IFT rail', () => {
  // 1. bharatp / bharatpe must NOT match Bharat Petroleum, while Bharat P STILL matches
  assert.notEqual(matchKnownMerchant('UPI/DR/123/SPORTS G/YESB/bharatp/Pay To').display, 'Bharat Petroleum');
  assert.notEqual(matchKnownMerchant('UPI/DR/123/PRAMOD B/FDRL/bharatp/Pay to BharatPe Merchant').display, 'Bharat Petroleum');
  assert.equal(matchKnownMerchant('UPI/DR/123/Bharat P/UTIB/pinelab/UPI').display, 'Bharat Petroleum');
  assert.equal(matchKnownMerchant('UPI/DR/123/Bharat P/UTIB/pinelab/UPI').category, 'Transport');

  const [bharatpRes, bharatPetRes, indiaIdeasRes, finIftDebit, finIftCredit, nachSeil, nachCanbank, nachInb, nachMoil, nachPtc, nachSamv] = classifyStatementRowsTier1({
    rows: [
      {description: 'UPI/DR/123/SPORTS G/YESB/bharatp/Pay To', direction: 'debit', amount: 300},
      {description: 'UPI/DR/123/Bharat P/UTIB/pinelab/UPI', direction: 'debit', amount: 1200},
      {description: 'Ecom/12345/IndiaIdeas/PINEL ABS/', direction: 'debit', amount: 500},
      {description: 'FIN_IFT/123456/ACCOUNT', direction: 'debit', amount: 1000},
      {description: 'FIN_IFT/123457/ACCOUNT', direction: 'credit', amount: 1000},
      {description: 'NACH/CR/SEIL FIN DIV/24-25', direction: 'credit', amount: 150},
      {description: 'NACH/CR/CANBANK DIV/2025', direction: 'credit', amount: 220},
      {description: 'NACH/CR/INB FIN DIV/2025', direction: 'credit', amount: 180},
      {description: 'NACH/CR/MOIL/2025', direction: 'credit', amount: 90},
      {description: 'NACH/CR/PTC INDIA/2025', direction: 'credit', amount: 110},
      {description: 'NACH/CR/SAMVARDHANA MOTHERSO/2025', direction: 'credit', amount: 75},
    ],
    workspaceType: 'ca',
    categories: CATEGORIES,
  });

  assert.notEqual(bharatpRes.categoryName, 'Transport');
  assert.equal(bharatpRes.merchantName, 'Sports G');
  assert.equal(bharatPetRes.categoryName, 'Transport');
  assert.equal(bharatPetRes.merchantName, 'Bharat Petroleum');

  // 2. IndiaIdeas + PINEL ABS preserves IndiaIdeas (BillDesk Gateway) and routes to Transfers
  assert.equal(indiaIdeasRes.merchantName, 'IndiaIdeas (BillDesk Gateway)');
  assert.equal(indiaIdeasRes.categoryName, 'Transfers');
  assert.notEqual(indiaIdeasRes.categoryName, 'Subscriptions');
  assert.notEqual(indiaIdeasRes.categoryName, 'Business Purchases');

  // 4. FIN_IFT always maps to internet_banking & Transfers
  assert.equal(finIftDebit.paymentRail, 'internet_banking');
  assert.equal(finIftDebit.categoryName, 'Transfers');
  assert.equal(finIftCredit.paymentRail, 'internet_banking');
  assert.equal(finIftCredit.categoryName, 'Transfers');

  // 4. NACH corporate dividends map to Dividends & Returns with clean names
  assert.equal(nachSeil.categoryName, 'Dividends & Returns');
  assert.equal(nachSeil.merchantName, 'SEIL');
  assert.equal(nachCanbank.categoryName, 'Dividends & Returns');
  assert.equal(nachCanbank.merchantName, 'Canara Bank');
  assert.equal(nachInb.categoryName, 'Dividends & Returns');
  assert.equal(nachInb.merchantName, 'Indian Bank');
  assert.equal(nachMoil.categoryName, 'Dividends & Returns');
  assert.equal(nachMoil.merchantName, 'MOIL');
  assert.equal(nachPtc.categoryName, 'Dividends & Returns');
  assert.equal(nachPtc.merchantName, 'PTC India');
  assert.equal(nachSamv.categoryName, 'Dividends & Returns');
  assert.equal(nachSamv.merchantName, 'Samvardhana Motherson');
  assert.ok(!/mothership/i.test(nachSamv.merchantName ?? ''));

  // 3. UPI rail "Card Payment To" guard in transactionMeaning
  const upiGuard = transactionMeaning({
    merchant_raw: 'UPI/DR/123456789012/SAMPLE MERCH/AIRP/merchant/Pay Via Razorpay',
    transaction_label: 'Card Payment To Sample Merch',
    payment_rail: 'upi',
    direction: 'debit',
  });
  assert.equal(upiGuard.title, 'UPI Payment To Sample Merch');
});

test('(g) Pre-merge audit guards: NACH equity scoping, BillDesk merchant safety, and Bharat P Jain person name', () => {
  // Person name "BHARAT P JAIN" must NOT match Bharat Petroleum
  assert.notEqual(matchKnownMerchant('UPI/DR/123/BHARAT P JAIN/HDFC/bharat/UPI').display, 'Bharat Petroleum');
  assert.notEqual(isolateCounterpartyAndLabel('UPI/DR/123/BHARAT P JAIN/HDFC/bharat/UPI', 'debit').merchantName, 'Bharat Petroleum');
  assert.equal(isolateCounterpartyAndLabel('UPI/DR/123/Bharat P/UTIB/pinelab/UPI', 'debit').merchantName, 'Bharat Petroleum');

  const rows = classifyStatementRowsTier1({
    rows: [
      {description: 'INB/NEFT/12345/VENDOR CO/SBIN/TRANSFER', direction: 'debit', amount: 500},
      {description: 'NEFT/123/PTC INDIA/CR', direction: 'credit', amount: 500},
      {description: 'NEFT/123/RAIL VIKAS NIGAM/CR', direction: 'credit', amount: 500},
      {description: 'NEFT/123/SAMVARDHANA MOTHERSON/CR', direction: 'credit', amount: 500},
      {description: 'NEFT/123/MOIL LTD/VENDOR', direction: 'debit', amount: 500},
      {description: 'UPI/DR/123/SEIL FIN DIV/SBIN/upi', direction: 'debit', amount: 500},
      {description: 'UPI/DR/102789005792/Apple Se/HDFC/billdes/APPLAMP', direction: 'debit', amount: 199},
      {description: 'UPI/REV/102789005792/Apple Se/HDFC/billdes/Revers', direction: 'credit', amount: 199},
      {description: 'UPI/DR/123/BHARAT P JAIN/HDFC/bharat/UPI', direction: 'debit', amount: 300},
    ],
    workspaceType: 'ca',
    categories: CATEGORIES,
  });

  for (let i = 0; i <= 5; i++) {
    assert.notEqual(rows[i].categoryName, 'Dividends & Returns', `row ${i} leaked to Dividends & Returns`);
  }
  assert.equal(rows[6].categoryName, 'Subscriptions');
  assert.equal(rows[7].categoryName, 'Refunds & Reversals');
  assert.notEqual(rows[8].categoryName, 'Transport');
});

test('(h) QA Round 4: PPI wallet top-ups, BharatPe plain person QR vs business keyword, and NACH JSL/ASHOKLEYLTD scoping', () => {
  const CATS_WITH_PT = [
    ...CATEGORIES,
    {id: 'c-pt', name: 'Personal Transfer', kind: 'transfer'},
  ];

  const rows = classifyStatementRowsTier1({
    rows: [
      {description: 'UPI/DR/100200300401/USER WALLET/P PIW/wallet@ppi/Add', direction: 'debit', amount: 500},
      {description: 'UPI/DR/100200300402/MOBIKWIK/PPIW/mobikwik@ikwik/TopUp', direction: 'debit', amount: 1000},
      {description: 'UPI/DR/100200300403/PAYTM WALLET/PYTM/wallet/Load', direction: 'debit', amount: 250},
      {description: 'UPI/DR/100200300404/AMAZON PAY BALANCE/AMZN/amzn/Load', direction: 'debit', amount: 750},
      {description: 'UPI/REV/100200300401/MOBIKWIK/PPIW/Reversal', direction: 'credit', amount: 500},
      {description: 'UPI/DR/100200300405/PERSON B/FDRL/bharatp/Pay to BharatPe Merchant', direction: 'debit', amount: 300},
      {description: 'UPI/DR/100200300406/METRO ELECTRONICS/UTIB/bharatpe.123@fbpe/UPI', direction: 'debit', amount: 1800},
      {description: 'NACH/CR/JSL IDV24/INE999A01012', direction: 'credit', amount: 420},
      {description: 'NACH/CR/ASHOKLEYLTD FIN DIV 2025/INE208A01029', direction: 'credit', amount: 610},
      {description: 'UPI/DR/100200300407/JSL/HDFC/jsl@okhdfcbank/Order', direction: 'debit', amount: 200},
      {description: 'NACH/DR/JSL/1234567890', direction: 'debit', amount: 900},
      {description: 'UPI/CR/123456789012/SAMPLE USER/PPIW/9990000/Paid securely via FamApp', direction: 'credit', amount: 300},
      {description: 'UPI/DR/123456789012/SAMPLE USER/PPIW/9990000/UPI', direction: 'debit', amount: 300},
      {description: 'UPI/DR/123456789012/Mobikwik/P PIW/ombk.aa/UPI', direction: 'debit', amount: 500},
      {description: 'UPI/DR/123456789012/SPORTS G/YESB/bharatp/Pay To', direction: 'debit', amount: 450},
    ],
    workspaceType: 'personal',
    categories: CATS_WITH_PT,
  });

  // Bare PPIW/P PIW without explicit wallet brand must NOT force Transfers
  assert.equal(rows[0].categoryName, null);
  assert.equal(rows[11].categoryName, null);
  assert.equal(rows[12].categoryName, null);
  // Explicit wallet top-up brands route to Transfers
  assert.equal(rows[1].categoryName, 'Transfers');
  assert.equal(rows[2].categoryName, 'Transfers');
  assert.equal(rows[3].categoryName, 'Transfers');
  assert.equal(rows[13].categoryName, 'Transfers');
  // Reversal skips wallet rule -> Refunds & Reversals
  assert.equal(rows[4].categoryName, 'Refunds & Reversals');

  // Plain BharatPe person QR -> Personal Transfer (not Business Purchases)
  assert.equal(rows[5].categoryName, 'Personal Transfer');
  assert.notEqual(rows[5].categoryName, 'Business Purchases');
  // Business keyword on BharatPe QR preserves business category
  assert.equal(rows[6].categoryName, 'Shopping');
  // Merchant BharatPe QR without "Pay to BharatPe Merchant" stays null for AI (not hard-routed to Personal Transfer/Other)
  assert.equal(rows[14].categoryName, null);

  // NACH dividend cleanup & JSL scoping
  assert.equal(rows[7].categoryName, 'Dividends & Returns');
  assert.equal(rows[7].merchantName, 'Jindal Stainless');
  assert.equal(rows[8].categoryName, 'Dividends & Returns');
  assert.equal(rows[8].merchantName, 'Ashok Leyland');

  // Negative: non-NACH JSL and debit NACH JSL must NOT expand to Jindal Stainless or Dividends & Returns
  assert.notEqual(rows[9].merchantName, 'Jindal Stainless');
  assert.notEqual(rows[9].categoryName, 'Dividends & Returns');
  assert.notEqual(rows[10].merchantName, 'Jindal Stainless');
  assert.notEqual(rows[10].categoryName, 'Dividends & Returns');

  // BharatPe business-keyword exemption vs plain individual debit vs SPORTS G
  const bharatPeRows = classifyStatementRowsTier1({
    rows: [
      {description: 'UPI/DR/123456789012/SAMPLE MEDICAL STORE/FDRL/bharatp/Pay to BharatPe Merchant', direction: 'debit', amount: 420},
      {description: 'UPI/DR/123456789012/SAMPLE TRADERS/FDRL/bharatp/Pay to BharatPe Merchant', direction: 'debit', amount: 1500},
      {description: 'UPI/DR/123456789012/PERSON B/FDRL/bharatp/Pay to BharatPe Merchant', direction: 'debit', amount: 300},
      {description: 'UPI/DR/123456789012/SPORTS G/YESB/bharatp/Pay To', direction: 'debit', amount: 450},
    ],
    workspaceType: 'personal',
    categories: CATS_WITH_PT,
  });
  assert.equal(bharatPeRows[0].categoryName, null);
  assert.equal(bharatPeRows[1].categoryName, null);
  assert.equal(bharatPeRows[2].categoryName, 'Personal Transfer');
  assert.equal(bharatPeRows[3].categoryName, null);
});
