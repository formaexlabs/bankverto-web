import assert from 'node:assert/strict';
import { parseUniversalNarration } from '../lib/universal-narration-parser.ts';
import { transactionMeaning } from '../lib/transaction-meaning.ts';

// 1. Kotak Mahindra Bank formats (Personal & CA lenses)
const kotakCases = [
  {
    raw: 'ATL/1601/800032/+Lamington roadMUMBAIM221225/12:24 535612006071',
    direction: 'debit',
    personal: 'ATM Cash Withdrawal — Lamington Road Mumbai',
    ca: 'Cash Withdrawal (ATM) — Lamington Road Mumbai',
    category: 'Cash & ATM',
    rail: 'atm',
  },
  {
    raw: 'ATW/1601/800032/+Opp HarikishandasMUMBAIM221225/12:24',
    direction: 'debit',
    personal: 'ATM Cash Withdrawal — Opp Harikishandas Mumbai',
    ca: 'Cash Withdrawal (ATM) — Opp Harikishandas Mumbai',
    category: 'Cash & ATM',
    rail: 'atm',
  },
  {
    raw: 'PCD/1601/RAZ*Fitshit Health Sol/utiMum240525/10:46 514405008402',
    direction: 'debit',
    personal: 'Boldfit (Fitshit Health) via Razorpay (Card)',
    ca: 'Card Payment — Boldfit (Fitshit Health) via Razorpay',
    category: 'Health & Fitness',
    rail: 'card',
  },
  {
    raw: 'I.B TRF TO CARD NO 414767XXXXXX3608 VPI-131925679',
    direction: 'debit',
    personal: 'Credit Card Bill Payment (•••• 3608)',
    ca: 'Credit Card Settlement (•••• 3608)',
    category: 'Credit Card Payments',
    rail: 'internet_banking',
  },
  {
    raw: 'UPI_CRADJ_U2_TDT_190126_395761564060_21JAN2026_DC1 FOS2602113923662',
    direction: 'credit',
    personal: 'UPI Failed Transaction Reversal',
    ca: 'UPI Reversal / Adjustment (RRN 395761564060)',
    category: 'Refunds & Reversals',
    rail: 'bank_adjustment',
  },
  {
    raw: 'SentIMPS534712338791A C Choudh/HDFCX6000/Fees Paid',
    direction: 'debit',
    personal: 'A C Choudh — Fees Paid (IMPS)',
    ca: 'IMPS Payment — A C Choudh — Fees Paid',
    category: 'Education',
    rail: 'imps',
  },
  {
    raw: 'Recd:IMPS/603111325952/PROF SACHI/KKBK/X7219/Daksh',
    direction: 'credit',
    personal: 'IMPS Received from Prof Sachi — Daksh',
    ca: 'IMPS Receipt — Prof Sachi — Daksh',
    category: 'Transfers',
    rail: 'imps',
  },
  {
    raw: 'IB:OWN A/C TRF MWFA123456',
    direction: 'debit',
    personal: 'Self Transfer (Own Account)',
    ca: 'Contra — Own Account Transfer',
    category: 'Transfers',
    rail: 'internet_banking',
  },
  {
    raw: 'NACH-10-CR-CHENNAI GPO-123456',
    direction: 'credit',
    personal: 'NACH Credit — Chennai Gpo',
    ca: 'NACH Credit — Chennai Gpo',
    category: 'Dividends & Returns',
    rail: 'nach',
  },
  {
    raw: 'BY CLG INST 479729/12-05-25/HDFC/MUMBAI',
    direction: 'credit',
    personal: 'Cheque Clearing Deposit (HDFC Mumbai)',
    ca: 'Cheque Clearing Deposit (HDFC Mumbai)',
    category: 'Transfers',
    rail: 'cheque',
  },
  {
    raw: 'O/W RTN:479729:FUNDS INSUFFICIENT',
    direction: 'debit',
    personal: 'Outward Cheque Returned Unpaid (Funds Insufficient)',
    ca: 'Outward Cheque Returned Unpaid (Funds Insufficient)',
    category: 'Refunds & Reversals',
    rail: 'cheque',
  },
];

for (const c of kotakCases) {
  const p = transactionMeaning({ merchant_raw: c.raw, direction: c.direction }, 'personal');
  const ca = transactionMeaning({ merchant_raw: c.raw, direction: c.direction }, 'ca');
  assert.equal(p.title, c.personal, `Personal mismatch for ${c.raw}`);
  assert.equal(ca.title, c.ca, `CA mismatch for ${c.raw}`);
  assert.equal(p.inferredCategory, c.category, `Category mismatch for ${c.raw}`);
  assert.equal(p.rail, c.rail, `Rail mismatch for ${c.raw}`);
}

// 2. Truncated 17-char Kotak UPI merchant names
const truncatedUpi = [
  ['UPI/Brihan Mumbai E/123456789012/Bill', 'BEST Electricity (Brihanmumbai)', 'Utilities'],
  ['UPI/Zepto Marketpla/123456789012/Groceries', 'Zepto', 'Groceries'],
  ['UPI/Jankharias Imag/123456789012/Scan', "Jankharia's Imaging", 'Healthcare & Pharmacy'],
  ['UPI/Patidar Homeopa/123456789012/Clinic', 'Patidar Homeopathic Clinic', 'Healthcare & Pharmacy'],
  ['UPI/Samast Technolo/123456789012/Refund', 'Magicpin (Samast Technologies)', 'Refunds & Reversals'],
];
for (const [raw, party, category] of truncatedUpi) {
  const res = transactionMeaning({ merchant_raw: raw, direction: raw.includes('Refund') ? 'credit' : 'debit' }, 'personal');
  assert.ok(res.title.includes(party), `${raw} -> ${res.title}`);
  assert.equal(res.inferredCategory, category, `${raw} -> ${res.inferredCategory}`);
}

// 3. SBI / HDFC / ICICI / Axis formats
const indianBankCases = [
  ['BY TRANSFER-NEFT*HDFC0000240*N245263189012345*ACME LOGISTICS PVT LTD', 'credit', 'NEFT Received from Acme Logistics', 'NEFT Receipt — Acme Logistics', 'neft'],
  ['RTGS-ICIC0000104-INV998877-GLOBAL CORP', 'debit', 'Global', 'RTGS Payment —', 'rtgs'],
  ['MMT/IMPS/609344556677/Consulting Fee/PRIYA NAIR/HDFC0000123', 'credit', 'IMPS Received from Priya Nair — Consulting Fee', 'IMPS Receipt — Priya Nair — Consulting Fee', 'imps'],
  ['CWDR/1601/800032/Nariman Point/12:24 535612006071', 'debit', 'ATM Cash Withdrawal — Nariman Point', 'Cash Withdrawal (ATM) — Nariman Point', 'atm'],
  ['UPI-ZOMATO-123456789012-Order', 'debit', 'Zomato', 'UPI Payment — Zomato', 'upi'],
];
for (const [raw, dir, pMatch, caMatch, rail] of indianBankCases) {
  const p = parseUniversalNarration(raw, dir, 'personal');
  const ca = parseUniversalNarration(raw, dir, 'ca');
  assert.ok(p && p.title.includes(pMatch), `${raw} personal -> ${p?.title}`);
  assert.ok(ca && ca.title.includes(caMatch), `${raw} ca -> ${ca?.title}`);
  assert.equal(p?.rail, rail, `${raw} rail`);
}

// 4. International protocols (US, UK, EU, CA, AU, SG, BR, UAE, SWIFT)
const intlCases = [
  ['ORIG CO NAME:GUSTO PAYROLL CO ENTRY DESCR:PAYROLL SEC:PPD', 'credit', 'ACH Received from Gusto Payroll — Payroll', 'Salary & Payroll', 'ach'],
  ['ZELLE PAYMENT FROM JOHN DOE CONF#ABC123', 'credit', 'Zelle Received from John Doe', 'Transfers', 'zelle'],
  ['FEDNOW INSTANT CREDIT FROM ACME INC REF:FN998877', 'credit', 'FedNow Received from Acme', 'Transfers', 'fednow'],
  ['FEDWIRE TRANSFER TO CLOUD VENDOR REF:FW112233', 'debit', 'Fedwire', 'Transfers', 'wire'],
  ['FP 12JAN26 09:15 FROM JANE SMITH REF 887766', 'credit', 'Faster Payments Received from Jane Smith', null, 'faster_payments'],
  ['DIRECT DEBIT VODAFONE LTD REF 9988776655 DDR', 'debit', 'Utility Provider (Direct Debit)', 'Utilities', 'direct_debit'],
  ['STANDING ORDER LANDLORD RENT STO 112233', 'debit', 'Landlord Rent (Standing Order)', 'Housing', 'standing_order'],
  ['CHAPS TRANSFER TO SOLICITOR LLP REF CH9988', 'debit', 'Solicitor (CHAPS)', null, 'wire'],
  ['SEPA LASTSCHRIFT DEUTSCHE TELEKOM AG SVWZ+INTERNET BILL EREF+DT998877', 'debit', 'Utility Provider — Internet Bill (SEPA)', 'Utilities', 'sepa'],
  ['VIREMENT SEPA FROM CLIENT SARL EREF+FR112233', 'credit', 'SEPA Received from Client Sarl', null, 'sepa'],
  ['INTERAC E-TRANSFER RECEIVED FROM DAVID CHEN REF C1AB2CD3', 'credit', 'Interac e-Transfer Received from David Chen', 'Transfers', 'other'],
  ['OSKO PAYMENT TO SYDNEY WATER PAYID 61299998888', 'debit', 'Utility Provider (Osko / PayID)', 'Utilities', 'other'],
  ['BPAY PAYMENT TO ORIGIN ENERGY BILLER CODE 12345', 'debit', 'Utility Provider (BPAY)', 'Utilities', 'other'],
  ['PAYNOW FAST TRANSFER FROM TAN WEI MING OTHR 20260915SG112233', 'credit', 'PayNow Received from Tan Wei Ming', 'Transfers', 'other'],
  ['PIX RECEBIDO - CARLOS EDUARDO SILVA - CPF ***.456.789-**', 'credit', 'PIX Received from Carlos Eduardo Silva', 'Transfers', 'other'],
  ['UAEFTS CREDIT FROM EMIRATES CLIENT REF 99887766', 'credit', 'Uaefts Received from Emirates Client', 'Business & Client Receipts', 'other'],
  [':86:/EREF/INV-2026-88/ORDP/MAERSK LINE A/S/REMI/FREIGHT SETTLEMENT', 'credit', 'SWIFT Received from Maersk Line', 'Business & Client Receipts', 'wire'],
];
for (const [raw, dir, expectedTitle, expectedCat, expectedRail] of intlCases) {
  const res = transactionMeaning({ merchant_raw: raw, direction: dir }, 'personal');
  assert.ok(res.title.includes(expectedTitle), `${raw} -> ${res.title}`);
  if (expectedCat !== null) assert.equal(res.inferredCategory, expectedCat, `${raw} -> ${res.inferredCategory}`);
  assert.equal(res.rail, expectedRail, `${raw} rail -> ${res.rail}`);
}

console.log('PASS universal narration parser & transactionMeaning across Kotak, Indian banks, and international protocols');

// 5. Indian brokerage, digital subscriptions, UPI Lite & negative guardrails
{
  const { matchKnownMerchant } = await import('../lib/universal-narration-parser.ts');
  const positiveMerchants = [
    ['UPI/LiteLoad/123456789012/TopUp', 'UPI Lite Top-Up', 'Transfers'],
    ['UPI/DR/123456789012/mStockic/HDFC/Merchant', 'mStock (Mirae Asset)', 'Investments'],
    ['UPI/DR/123456789012/Fyers Se/ICIC/Margin', 'Fyers Securities', 'Investments'],
    ['IMPS/123456789012/FYERSSECURIT IES/HDFC0000123/Fund', 'Fyers Securities', 'Investments'],
    ['UPI/DR/123456789012/Tradetron/YESB/Algo', 'Tradetron', 'Investments'],
    ['UPI/DR/123456789012/Bookmysh/AXIS/Tickets', 'BookMyShow', 'Entertainment'],
    ['POS-VISA/GOOGLEPLAY/MUMBAI/1234', 'Google Play', 'Subscriptions'],
    ['UPI/DR/123456789012/APPLE ME/HDFC/Plan', 'Apple Media Services', 'Subscriptions'],
    ['NEFT/MIRAE ASSET CAPITAL MARKETS/REF123', 'Mirae Asset Capital Markets', 'Investments'],
  ];
  for (const [raw, expectedName, expectedCat] of positiveMerchants) {
    const m = matchKnownMerchant(raw);
    assert.equal(m.display, expectedName, `merchant name mismatch for ${raw}`);
    assert.equal(m.category, expectedCat, `merchant category mismatch for ${raw}`);
  }
  // Existing Google Pay Rewards rule must NOT be shadowed by Google Play
  const gpay = matchKnownMerchant('UPI/CR/123456789012/GOOGLE INDIA DI/Reward');
  assert.equal(gpay.display, 'Google Pay Rewards');
  assert.equal(gpay.category, 'Refunds & Reversals');

  // Negative guardrails
  assert.equal(matchKnownMerchant('UPI/DR/123456789012/PINEAPPLE JUICE/Snack').category, null);
  assert.equal(matchKnownMerchant('INTERNAL TRANSFER TO SAVINGS').category, null);
  assert.equal(matchKnownMerchant('NACH/UNKNOWN CORP/123456').category, null);

  // QA Round 3: FIN_IFT rail, NACH dividend title, UPI Credit Adjustment, BharatPe vs Bharat Petroleum, IRCTC casing
  const finIft = parseUniversalNarration('FIN_IFT/123456/ACCOUNT', 'debit');
  assert.equal(finIft?.rail, 'internet_banking');
  assert.equal(finIft?.railLabel, 'Online banking');

  const nachDivMeaning = transactionMeaning({
    merchant_raw: 'NACH/CR/SEIL FIN DIV/24-25',
    direction: 'credit',
    payment_rail: 'nach',
  });
  assert.equal(nachDivMeaning.title, 'NACH Dividend Credit From SEIL');
  assert.ok(!/NACH credit received/i.test(nachDivMeaning.title));

  const magariRev = transactionMeaning({
    merchant_raw: 'UPI/REV/555666777888/MAGARI/Vyapar./Reversal',
    transaction_label: 'UPI Refund From Magari',
    direction: 'credit',
    payment_rail: 'upi',
  });
  assert.equal(magariRev.title, 'UPI Refund From Magari');

  const adjMeaning = transactionMeaning({
    merchant_raw: 'UPI/CREDIT ADJUSTMENT/444555666777/HDFC/ADJ',
    direction: 'credit',
    payment_rail: 'upi',
  });
  assert.equal(adjMeaning.title, 'UPI Credit Adjustment');

  const irctcLabel = transactionMeaning({
    merchant_raw: 'UPI/DR/123456789012/IRCTC/SBIN/bdpg2.i/UPI',
    transaction_label: 'UPI Payment To Irctc',
    direction: 'debit',
    payment_rail: 'upi',
  });
  assert.equal(irctcLabel.title, 'UPI Payment To IRCTC');

  assert.equal(matchKnownMerchant('SAMVARDHANA MOTHERSHIP').display, 'Samvardhana Motherson');
  assert.notEqual(matchKnownMerchant('UPI/DR/123/PRAMOD B/FDRL/bharatp/Pay to BharatPe Merchant').display, 'Bharat Petroleum');
  assert.notEqual(matchKnownMerchant('UPI/DR/123/BHARAT P JAIN/HDFC/bharat/UPI').display, 'Bharat Petroleum');
  assert.equal(matchKnownMerchant('UPI/DR/123/Bharat P/UTIB/pinelab/UPI').display, 'Bharat Petroleum');
  assert.equal(matchKnownMerchant('NEFT/123/PTC INDIA/CR').category, null);
  console.log('PASS Indian brokerage, subscriptions, UPI Lite & negative merchant guardrails');
}

// 6. QA Round 4: Space-split 4-char IFSC scrubber, NACH dividend cleanup, gpayrec, Amazon co-brand, shop code stem, IMPS unmerged names
{
  const { isolateCounterpartyAndLabel } = await import('../lib/universal-narration-parser.ts');

  const splitIfscCases = [
    ['UPI/DR/100100100101/SAMPLE PAYEE/B ARB/sample@barodampay/Pay', 'Sample Payee'],
    ['UPI/REV/100100100101/SAMPLE PAYEE/B ARB/sample@barodampay/Reversal', 'Sample Payee'],
    ['UPI/DR/100100100102/ANOTHER SHOP/I CIC/shop@icici/UPI', 'Another Shop'],
    ['UPI/DR/100100100103/TEST MERCHANT/H DFC/test@okhdfcbank/UPI', 'Test Merchant'],
    ['UPI/DR/100100100104/LOCAL CAFE/ut ib/cafe@axisbank/UPI', 'Local Cafe'],
    ['UPI/DR/100100100105/CORNER STORE/HDF C/store@hdfc/UPI', 'Corner Store'],
    ['UPI/DR/100100100106/USER WALLET/P PIW/wallet@ppi/UPI', 'User Wallet'],
    ['UPI/DR/100100100107/DEMO PARTY B ARB/UPI', 'Demo Party'],
  ];
  for (const [raw, expected] of splitIfscCases) {
    const dir = raw.includes('/REV/') ? 'credit' : 'debit';
    const iso = isolateCounterpartyAndLabel(raw, dir);
    assert.equal(iso.merchantName, expected, `split IFSC scrub failed for ${raw} -> ${iso.merchantName}`);
    const parsed = parseUniversalNarration(raw, dir);
    assert.ok(parsed && !/\b(?:B Arb|I Cic|H Dfc|Ut Ib|Hdf C|P Piw|Barb|Hdfc|Icic|Utib|Ppiw)\b/i.test(parsed.counterparty ?? ''), `parseUniversalNarration leaked IFSC for ${raw} -> ${parsed?.counterparty}`);
  }

  // gpayrec VPA debit -> Google Play
  const gpayIso = isolateCounterpartyAndLabel('UPI/DR/100200300408/GOOGLE/UTIB/gpayrec@okaxis/Subscription', 'debit');
  assert.equal(gpayIso.merchantName, 'Google Play');
  const gpayParsed = parseUniversalNarration('UPI/DR/100200300408/GOOGLE/UTIB/gpayrec@okaxis/Subscription', 'debit');
  assert.equal(gpayParsed?.counterparty, 'Google Play');
  assert.equal(gpayParsed?.category, 'Subscriptions');

  // Co-branded Amazon UPI behind issuer bank prefix
  const amzIso = isolateCounterpartyAndLabel('UPI/DR/100200300409/Rblbank/ICIC/amazon@apl/Amazon Order', 'debit');
  assert.equal(amzIso.merchantName, 'Amazon');
  const amzParsed = parseUniversalNarration('UPI/DR/100200300409/Rblbank/ICIC/amazon@apl/Amazon Order', 'debit');
  assert.equal(amzParsed?.counterparty, 'Amazon');

  // Shop code alphanumeric stem preserved over unrelated VPA fragment
  const shopStem = isolateCounterpartyAndLabel('UPI/DR/100200300410/B 10 MOB/HDFC/unrelated99@okhdfcbank/UPI', 'debit');
  assert.equal(shopStem.merchantName, 'B 10 Mob');
  const shopStemShort = isolateCounterpartyAndLabel('UPI/DR/100200300411/B 10/HDFC/unrelated99@okhdfcbank/UPI', 'debit');
  assert.equal(shopStemShort.merchantName, 'B 10');

  // NACH dividend cleanup & JSL scoping
  assert.equal(isolateCounterpartyAndLabel('NACH/CR/JSL IDV24/INE999A01012', 'credit').merchantName, 'Jindal Stainless');
  assert.equal(isolateCounterpartyAndLabel('NACH/CR/ASHOKLEYLTD FIN DIV 2025/INE208A01029', 'credit').merchantName, 'Ashok Leyland');
  assert.equal(isolateCounterpartyAndLabel('NACH/CR/DEMO CO DIV 24/INE111A01011', 'credit').merchantName, 'Demo Co');
  // Negative: non-NACH JSL must NOT expand
  assert.notEqual(isolateCounterpartyAndLabel('UPI/DR/100200300412/JSL/HDFC/jsl@okhdfcbank/Order', 'debit').merchantName, 'Jindal Stainless');
  assert.notEqual(isolateCounterpartyAndLabel('NEFT/CR/100200300413/JSL/TRANSFER', 'credit').merchantName, 'Jindal Stainless');

  // HDFC Securities must NOT be stripped to "Securities" by the IFSC scrubber
  assert.equal(isolateCounterpartyAndLabel('UPI/DR/123456789012/HDFC SEC/HDFC/hdfcsec/PremiaP', 'debit').merchantName, 'HDFC Securities');
  assert.equal(isolateCounterpartyAndLabel('UPI/REV/123456789012/HDFC SEC/HDFC/hdfcsec/Revers', 'credit').merchantName, 'HDFC Securities');
  assert.equal(parseUniversalNarration('UPI/DR/123456789012/HDFC SEC/HDFC/hdfcsec/PremiaP', 'debit')?.counterparty, 'HDFC Securities');
  assert.equal(parseUniversalNarration('UPI/REV/123456789012/HDFC SEC/HDFC/hdfcsec/Revers', 'credit')?.counterparty, 'HDFC Securities');

  // Negative: normal 2-word Indian names in IMPS stay unmerged
  const impsName = isolateCounterpartyAndLabel('IMPS/123456789012/ARJUN RAO/HDFC0000123/Transfer', 'debit');
  assert.equal(impsName.merchantName, 'Arjun Rao');

  // Trailing purpose remark stripped only after 2+ word person name (not shop names or single-word tokens)
  const rentIso = isolateCounterpartyAndLabel('UPI/DR/123456789012/RAMESH KUMAR RENT/HDFC/ramesh/UPI', 'debit');
  assert.equal(rentIso.merchantName, 'Ramesh Kumar');
  const rentParsed = parseUniversalNarration('UPI/DR/123456789012/RAMESH KUMAR RENT/HDFC/ramesh/UPI', 'debit');
  assert.equal(rentParsed?.counterparty, 'Ramesh Kumar');
  assert.equal(rentParsed?.category, 'Housing');
  assert.equal(rentParsed?.title, 'Ramesh Kumar — Rent (UPI)');

  const salaryIso = isolateCounterpartyAndLabel('UPI/CR/123456789012/RAMESH KUMAR SALARY/HDFC/ramesh/UPI', 'credit');
  assert.equal(salaryIso.merchantName, 'Ramesh Kumar');
  const salaryParsed = parseUniversalNarration('UPI/CR/123456789012/RAMESH KUMAR SALARY/HDFC/ramesh/UPI', 'credit');
  assert.equal(salaryParsed?.counterparty, 'Ramesh Kumar');
  assert.equal(salaryParsed?.category, 'Salary & Payroll');

  const rentalHub = isolateCounterpartyAndLabel('UPI/DR/123456789012/RENTAL HUB/HDFC/rentalhub/UPI', 'debit');
  assert.equal(rentalHub.merchantName, 'Rental Hub');
  const singleWordPrefix = isolateCounterpartyAndLabel('UPI/DR/123456789012/RAMESH RENT/HDFC/ramesh/UPI', 'debit');
  assert.equal(singleWordPrefix.merchantName, 'Ramesh Rent');
  const bizPrefix = isolateCounterpartyAndLabel('UPI/DR/123456789012/ABC MOTORS LOAN/HDFC/abcmotors/UPI', 'debit');
  assert.equal(bizPrefix.merchantName, 'Abc Motors Loan');
  const bareRemark = isolateCounterpartyAndLabel('UPI/DR/123456789012/RENT/HDFC/rent/UPI', 'debit');
  assert.equal(bareRemark.merchantName, 'Rent');

  console.log('PASS QA Round 4 universal narration parser polish');
}
