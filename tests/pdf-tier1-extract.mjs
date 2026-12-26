import assert from 'node:assert/strict';
import {
  isTier1NativePdfEnabled,
  parseIndianStatementDate,
  parseMoneyToken,
  parseTier1PdfPage,
} from '../lib/processing/pdf-tier1-extract.ts';

function item(str, x, y, width = 60, height = 10) {
  return { str, x, y, width, height };
}

// 1. Feature toggle defaults ON and respects explicit off values.
assert.equal(isTier1NativePdfEnabled({}), true);
assert.equal(isTier1NativePdfEnabled({ BANKVERTO_PDF_TIER1_NATIVE: '1' }), true);
assert.equal(isTier1NativePdfEnabled({ BANKVERTO_PDF_TIER1_NATIVE: '0' }), false);
assert.equal(isTier1NativePdfEnabled({ BANKVERTO_PDF_TIER1_NATIVE: 'false' }), false);
assert.equal(isTier1NativePdfEnabled({ BANKVERTO_PDF_TIER1_NATIVE: 'off' }), false);

// 2. Date parsing (DD/MM/YYYY, DD-MMM-YYYY, DD MMM YY, invalid date rejected).
assert.equal(parseIndianStatementDate('05/01/2026'), '2026-01-05');
assert.equal(parseIndianStatementDate('05-Jan-2026'), '2026-01-05');
assert.equal(parseIndianStatementDate('14 Sept 26'), '2026-09-14');
assert.equal(parseIndianStatementDate('2026-03-20'), '2026-03-20');
assert.equal(parseIndianStatementDate('31/02/2026'), null);

// 3. Money parsing (Indian grouping, DR/CR markers, rejects bare integer ref numbers).
assert.deepEqual(parseMoneyToken('1,23,456.78'), { decimal: '123456.78', explicitMarker: null });
assert.deepEqual(parseMoneyToken('₹ 500.00 DR'), { decimal: '-500.00', explicitMarker: 'dr' });
assert.deepEqual(parseMoneyToken('2500.50 CR'), { decimal: '2500.50', explicitMarker: 'cr' });
assert.deepEqual(parseMoneyToken('.50'), { decimal: '0.50', explicitMarker: null });
assert.equal(parseMoneyToken('12345678'), null);
assert.equal(parseMoneyToken('-'), null);

// 4. Full IDFC-style digital page with split Debit/Credit columns, multi-line narration,
//    both DD-MMM-YYYY and DD/MM/YYYY dates, and exact running balance math.
const idfcHeader = [
  item('IDFC FIRST Bank Statement of Account', 40, 790, 220),
  item('Statement Period: 01-Jan-2026 to 31-Jan-2026', 40, 772, 220),
  item('Transaction Date', 40, 735, 80),
  item('Value Date', 128, 735, 55),
  item('Particulars', 195, 735, 160),
  item('Debit', 370, 735, 55),
  item('Credit', 435, 735, 55),
  item('Balance', 505, 735, 65),
];

const idfcRows = [
  item('Opening Balance', 195, 712, 120),
  item('10,000.00', 505, 712, 65),

  // Row 1: multi-line debit narration
  item('02-Jan-2026', 40, 690, 75),
  item('02-Jan-2026', 128, 690, 55),
  item('UPI/DR/600123456/SWIGGY', 195, 690, 155),
  item('450.00', 370, 690, 55),
  item('9,550.00', 505, 690, 65),
  // Continuation line (no date, no money)
  item('ORDER FOOD DELIVERY BENGALURU', 195, 676, 155),

  // Row 2: credit with DD/MM/YYYY
  item('05/01/2026', 40, 654, 75),
  item('05/01/2026', 128, 654, 55),
  item('NEFT CR ACME TECHNOLOGIES SALARY', 195, 654, 155),
  item('50,000.00', 435, 654, 55),
  item('59,550.00', 505, 654, 65),

  // Row 3: large Indian-formatted debit
  item('10-Jan-2026', 40, 632, 75),
  item('10-Jan-2026', 128, 632, 55),
  item('IMPS/DR/RENT PAYMENT JAN', 195, 632, 155),
  item('1,234.56', 370, 632, 55),
  item('58,315.44', 505, 632, 65),

  item('Closing Balance', 195, 600, 120),
  item('58,315.44', 505, 600, 65),
];

const page1 = parseTier1PdfPage({
  pageNumber: 1,
  pdfPageNumber: 1,
  pageCount: 2,
  items: [...idfcHeader, ...idfcRows],
});

assert.equal(page1.tier2Required, false);
assert.equal(page1.reason, 'ok');
assert.equal(page1.balanceCheckedPairs, 3);
assert.equal(page1.extracted?.currency, 'INR');
assert.equal(page1.extracted?.openingBalance, '10000.00');
assert.equal(page1.extracted?.closingBalance, '58315.44');
assert.equal(page1.extracted?.rows.length, 3);
assert.deepEqual(page1.extracted?.rows[0], [
  '2026-01-02',
  'UPI/DR/600123456/SWIGGY ORDER FOOD DELIVERY BENGALURU',
  '-450.00',
  '9550.00',
]);
assert.deepEqual(page1.extracted?.rows[1], [
  '2026-01-05',
  'NEFT CR ACME TECHNOLOGIES SALARY',
  '50000.00',
  '59550.00',
]);
assert.deepEqual(page1.extracted?.rows[2], [
  '2026-01-10',
  'IMPS/DR/RENT PAYMENT JAN',
  '-1234.56',
  '58315.44',
]);

// 5. Continuation page (no repeated header) reuses page 1 columnMap cleanly.
const page2Items = [
  item('15-Jan-2026', 40, 740, 75),
  item('15-Jan-2026', 128, 740, 55),
  item('ATM CASH WITHDRAWAL', 195, 740, 155),
  item('2,000.00', 370, 740, 55),
  item('56,315.44', 505, 740, 65),
];
const page2 = parseTier1PdfPage({
  pageNumber: 2,
  pdfPageNumber: 2,
  pageCount: 2,
  items: page2Items,
  priorColumnMap: page1.columnMap,
  priorOpeningBalance: '58315.44',
  priorCurrency: page1.extracted?.currency ?? null,
});
assert.equal(page2.tier2Required, false);
assert.equal(page2.extracted?.rows.length, 1);
assert.deepEqual(page2.extracted?.rows[0], ['2026-01-15', 'ATM CASH WITHDRAWAL', '-2000.00', '56315.44']);

// 6. Balance mismatch MUST flag the page for Tier 2 (never silently accept bad math).
const badMathPage = parseTier1PdfPage({
  pageNumber: 1,
  pdfPageNumber: 1,
  pageCount: 1,
  items: [
    ...idfcHeader,
    item('02-Jan-2026', 40, 690, 75),
    item('UPI/DR/SWIGGY', 195, 690, 155),
    item('450.00', 370, 690, 55),
    item('9,550.00', 505, 690, 65),
    item('03-Jan-2026', 40, 670, 75),
    item('UPI/DR/ZOMATO', 195, 670, 155),
    item('500.00', 370, 670, 55),
    item('8,999.00', 505, 670, 65), // wrong: expected 9050.00
  ],
});
assert.equal(badMathPage.tier2Required, true);
assert.equal(badMathPage.reason, 'balance_mismatch');
assert.equal(badMathPage.extracted, null);

// 7. Scanned / empty page MUST flag Tier 2.
const emptyPage = parseTier1PdfPage({ pageNumber: 1, pdfPageNumber: 1, pageCount: 1, items: [] });
assert.equal(emptyPage.tier2Required, true);
assert.equal(emptyPage.reason, 'text_sanity_empty');

// 8. Mojibake page MUST flag Tier 2.
const mojibakePage = parseTier1PdfPage({
  pageNumber: 1,
  pdfPageNumber: 1,
  pageCount: 1,
  items: [item('\uFFFD\uFFFD\uFFFD\uE000\uE001\uFFFD 02/01/2026 100.00', 40, 700, 200)],
});
assert.equal(mojibakePage.tier2Required, true);
assert.equal(mojibakePage.reason, 'text_sanity_mojibake_chars');

// 9. 2-line wrapped header ("Transaction"/"Date", "Cheque"/"No") + left-aligned narration
//    starting left of centered "Particulars" header + optional blank Cheque No column.
const wrappedHeader = [
  item('BANK STATEMENT', 25, 480, 140),
  item('Transaction', 25, 395, 57),
  item('Value Date', 90, 395, 51),
  item('Particulars', 200, 395, 52),
  item('Cheque', 305, 395, 37),
  item('Debit', 370, 395, 25),
  item('Credit', 440, 395, 29),
  item('Balance', 515, 395, 38),
  item('Date', 28, 385, 22),
  item('No', 305, 385, 13),
];
const wrappedRows = [
  item('Opening Balance', 200, 370, 65),
  item('25,000.00', 515, 370, 42),
  item('02-Dec-2026', 25, 340, 46),
  item('02-Dec-2026', 90, 340, 46),
  item('EMI DEBIT 154716943', 152, 340, 82), // starts left of header x=200!
  item('5,000.00', 370, 340, 36),
  item('20,000.00', 515, 340, 42),
  item('03-Dec-2026', 25, 320, 46),
  item('03-Dec-2026', 90, 320, 46),
  item('SALARY CREDIT ACME', 152, 320, 90),
  item('10,000.00', 440, 320, 40),
  item('30,000.00', 515, 320, 42),
];
const wrappedPage = parseTier1PdfPage({
  pageNumber: 1,
  pdfPageNumber: 1,
  pageCount: 2,
  items: [...wrappedHeader, ...wrappedRows],
});
assert.equal(wrappedPage.tier2Required, false);
assert.equal(wrappedPage.reason, 'ok');
assert.equal(wrappedPage.extracted?.rows.length, 2);
assert.deepEqual(wrappedPage.extracted?.rows[0], ['2026-12-02', 'EMI DEBIT 154716943', '-5000.00', '20000.00']);
assert.deepEqual(wrappedPage.extracted?.rows[1], ['2026-12-03', 'SALARY CREDIT ACME', '10000.00', '30000.00']);
assert.ok(!wrappedPage.statementHeader.includes('Transaction'));

// Continuation page reusing the 2-line wrapped header columnMap.
const wrappedPage2 = parseTier1PdfPage({
  pageNumber: 2,
  pdfPageNumber: 2,
  pageCount: 2,
  items: [
    item('04-Dec-2026', 25, 400, 46),
    item('04-Dec-2026', 90, 400, 46),
    item('UPI/DR/GROCERY', 152, 400, 75),
    item('1,200.50', 370, 400, 36),
    item('28,799.50', 515, 400, 42),
  ],
  priorColumnMap: wrappedPage.columnMap,
  priorOpeningBalance: '30000.00',
  priorCurrency: 'INR',
});
assert.equal(wrappedPage2.tier2Required, false);
assert.deepEqual(wrappedPage2.extracted?.rows[0], ['2026-12-04', 'UPI/DR/GROCERY', '-1200.50', '28799.50']);

console.log('PASS pdf-tier1-extract: dates, Indian amounts, split D/C, multi-line narration, 2-line wrapped headers, left-aligned narration, continuation pages, balance check, and Tier 2 fallback');
