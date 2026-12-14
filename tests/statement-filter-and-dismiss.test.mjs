import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isNonTransactionSummaryOrZeroRow,
  reconcileStatementDeduplication,
} from '../lib/processing/statement-reconciler.ts';
import { reconcileAndAuditStatementRows } from '../lib/processing/ledger-reconciliation.ts';
import { pendingStatementRows } from '../lib/statement-evidence.ts';

test('multi-section filter drops summary, opening balance, 0.00 Auto Renewal, and Term Deposit summary rows while preserving genuine missing-amount rows', () => {
  const rows = [
    {
      transaction_date: '2026-03-01',
      description: 'Opening Balance',
      amount: '50000.00',
      direction: 'credit',
      running_balance: '50000.00',
      page: 1,
    },
    {
      transaction_date: '2026-03-02',
      description: 'UPI Payment To Coffee House',
      amount: '250.00',
      direction: 'debit',
      running_balance: '49750.00',
      page: 1,
    },
    {
      transaction_date: '2026-03-03',
      description: 'Auto Renewal',
      amount: '0.00',
      debit: '0.00',
      credit: '0.00',
      direction: 'debit',
      running_balance: '49750.00',
      page: 1,
    },
    {
      transaction_date: null,
      description: 'Statement Summary',
      amount: null,
      direction: null,
      running_balance: null,
      page: 2,
    },
    {
      transaction_date: null,
      description: 'Term Deposit Summary - FD 9012',
      amount: null,
      direction: null,
      running_balance: null,
      page: 2,
    },
    {
      transaction_date: '2026-03-04',
      description: 'NEFT Transfer To Acme Corp',
      amount: null,
      direction: 'debit',
      running_balance: null,
      page: 2,
    },
  ];

  assert.equal(isNonTransactionSummaryOrZeroRow(rows[0]), true);
  assert.equal(isNonTransactionSummaryOrZeroRow(rows[1]), false);
  assert.equal(isNonTransactionSummaryOrZeroRow(rows[2]), true);
  assert.equal(isNonTransactionSummaryOrZeroRow(rows[3]), true);
  assert.equal(isNonTransactionSummaryOrZeroRow(rows[4]), true);
  assert.equal(isNonTransactionSummaryOrZeroRow(rows[5]), false);

  const deduped = reconcileStatementDeduplication({
    rows,
    openingBalance: '50000.00',
    closingBalance: '49750.00',
  });

  // Only the real transaction and the genuine missing-amount row survive
  assert.equal(deduped.rows.length, 2);
  assert.equal(deduped.rows[0].description, 'UPI Payment To Coffee House');
  assert.equal(deduped.rows[1].description, 'NEFT Transfer To Acme Corp');
  assert.equal(deduped.rows[1].amount, null);
});

test('mathematical reconciliation gate suppresses review items within 0.01 tolerance and computes missing balance delta on gap', () => {
  const reconciled = reconcileAndAuditStatementRows({
    openingBalance: '1000.00',
    closingBalance: '900.01',
    rows: [
      {
        transaction_date: '2026-03-05',
        description: 'Card Payment To Bookshop',
        amount: '100.00',
        direction: 'debit',
        running_balance: '900.00',
      },
    ],
  });
  assert.equal(reconciled.audit.reconciled, true);
  assert.equal(reconciled.audit.missingBalanceDelta, null);

  const suppressed = pendingStatementRows({
    mathematically_complete: true,
    suppress_review_items: true,
    review_pending_rows: [
      { statement_sequence: 1, review_pending_fields: ['amount'] },
    ],
  });
  assert.deepEqual(suppressed, []);

  const gapped = reconcileAndAuditStatementRows({
    openingBalance: '1000.00',
    closingBalance: '750.00',
    rows: [
      {
        transaction_date: '2026-03-05',
        description: 'Card Payment To Bookshop',
        amount: '100.00',
        direction: 'debit',
        running_balance: '900.00',
      },
    ],
  });
  assert.equal(gapped.audit.reconciled, false);
  assert.equal(gapped.audit.missingBalanceDelta, '-150.00');
});

test('dismiss endpoints and UI components wire action=dismiss and batch dismissAll', () => {
  const reviewRoute = fs.readFileSync(
    path.join(process.cwd(), 'app/api/statement-review-row/route.ts'),
    'utf8',
  );
  assert.match(reviewRoute, /body\.action\s*===\s*['"]dismiss['"]/);
  assert.match(reviewRoute, /review_pending_rows/);
  assert.match(reviewRoute, /review_pending_count/);
  assert.match(reviewRoute, /dismissAll/);

  const partialDatesRoute = fs.readFileSync(
    path.join(process.cwd(), 'app/api/partial-dates/route.ts'),
    'utf8',
  );
  assert.match(partialDatesRoute, /body\.action\s*===\s*['"]dismiss['"]/);
  assert.match(partialDatesRoute, /missing_positions/);
  assert.match(partialDatesRoute, /dismissAll/);

  const evidenceReview = fs.readFileSync(
    path.join(process.cwd(), 'app/components/StatementEvidenceReview.tsx'),
    'utf8',
  );
  assert.match(evidenceReview, /Dismiss all/);
  assert.match(evidenceReview, /action:\s*['"]dismiss['"]/);

  const partialDatesUi = fs.readFileSync(
    path.join(process.cwd(), 'app/components/PartialDateCompletion.tsx'),
    'utf8',
  );
  assert.match(partialDatesUi, /Dismiss all/);
  assert.match(partialDatesUi, /action:\s*['"]dismiss['"]/);
});
