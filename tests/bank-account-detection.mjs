import assert from 'node:assert/strict';
import {
  DETECTED_ACCOUNT_VERSION,
  extractIssuerAccountHints,
  findSuggestedFinancialAccount,
  resolveStatementDetectedAccount,
} from '../lib/bank-account-detection.ts';

// 1. IDFC header with IDFB IFSC + masked phone ******4633 + rows mentioning HDFC / HDFC0004633
{
  const headerText = [
    'STATEMENT OF ACCOUNT',
    'CUSTOMER ID : 1234566860',
    'ACCOUNT NO : 10071749316',
    'STATEMENT PERIOD : 2025-12-01 TO 2026-11-30',
    'INDIA IFSC : IDFB0040111',
    'PHONE NO : ******4633',
    'Opening Balance Total Debit Total Credit Closing Balance',
    'Transaction Date Particulars Debit Credit Balance',
    '2025-12-01 NEFT HDFC0004633 Counterparty HDFC Bank 500.00 1000.00',
  ].join('\n');

  const detected = extractIssuerAccountHints({
    filename: 'IDFCFIRSTBankstatement_10071749316.pdf',
    headerText,
  });

  assert.equal(detected.bankName, 'IDFC FIRST');
  assert.equal(detected.last4, '9316');
  assert.equal(detected.source, 'header_ifsc');
}

// 2. HDFC header + masked account XXXX1234 + rows mentioning IDFC / SBI
{
  const headerText = [
    'HDFC Bank Ltd.',
    'Account Number: XXXX-XXXX-1234',
    'Date Narration Withdrawal Deposit Closing Balance',
    '2025-12-02 IMPS IDFC FIRST SBI Transfer 1200.00 8800.00',
  ].join('\n');

  const detected = extractIssuerAccountHints({
    filename: 'statement.pdf',
    headerText,
  });

  assert.equal(detected.bankName, 'HDFC');
  assert.equal(detected.last4, '1234');
  assert.equal(detected.source, 'header_name');
}

// 3. Filename fallback only when header metadata is missing
{
  const detected = extractIssuerAccountHints({
    filename: 'IDFCFIRSTBankstatement_10071749316.pdf',
    headerText: 'STATEMENT OF ACCOUNT\nPERIOD: 2025-12-01 TO 2026-11-30',
  });

  assert.equal(detected.bankName, 'IDFC FIRST');
  assert.equal(detected.last4, null);
  assert.equal(detected.source, 'filename');
}

// 4. Missing labeled account number returns last4: null (never phone/UTR/IFSC/address)
{
  const headerText = [
    'STATEMENT OF ACCOUNT',
    'IFSC : IDFB0040111',
    'PHONE NO : ******4633',
    'UTR REF : 123456789012',
    'PIN CODE : 400051',
    'CUSTOMER ID : 9988776655',
  ].join('\n');

  const detected = extractIssuerAccountHints({
    filename: 'monthly.pdf',
    headerText,
  });

  assert.equal(detected.bankName, 'IDFC FIRST');
  assert.equal(detected.last4, null);
  assert.equal(detected.source, 'header_ifsc');
}

// 5. Saved HDFC ••••4633 must NOT hijack an IDFC statement
{
  const accounts = [
    { id: 'acct-hdfc', name: 'HDFC Savings', institution: 'HDFC Bank', last4: '4633', active: true },
    { id: 'acct-idfc', name: 'IDFC First Savings', institution: 'IDFC FIRST Bank', last4: '9316', active: true },
  ];

  // Even if detected last4 somehow equaled 4633, bank mismatch blocks HDFC
  assert.equal(findSuggestedFinancialAccount(accounts, 'IDFC FIRST', '4633'), undefined);
  // Correct bank + matching last4 matches IDFC
  assert.equal(findSuggestedFinancialAccount(accounts, 'IDFC FIRST', '9316')?.id, 'acct-idfc');
  // Correct bank with no detected last4 matches sole IDFC account
  assert.equal(findSuggestedFinancialAccount(accounts, 'IDFC FIRST', null)?.id, 'acct-idfc');
  // Only HDFC saved -> must NOT suggest HDFC for IDFC statement
  assert.equal(findSuggestedFinancialAccount([accounts[0]], 'IDFC FIRST', null), undefined);
  assert.equal(findSuggestedFinancialAccount([accounts[0]], 'IDFC FIRST', '4633'), undefined);
}

// 6. Conflicting headers return null (hide banner)
{
  const conflictingIfsc = extractIssuerAccountHints({
    filename: 'IDFCFIRSTBankstatement.pdf',
    headerText: 'IFSC : IDFB0040111\nIFSC : HDFC0004633\nACCOUNT NO : 10071749316',
  });
  assert.equal(conflictingIfsc.bankName, null);
  assert.equal(conflictingIfsc.last4, null);
  assert.equal(conflictingIfsc.source, 'ambiguous');

  const conflictingIfscVsName = extractIssuerAccountHints({
    filename: 'statement.pdf',
    headerText: 'HDFC Bank Statement\nIFSC : IDFB0040111\nACCOUNT NO : 10071749316',
  });
  assert.equal(conflictingIfscVsName.bankName, null);
  assert.equal(conflictingIfscVsName.last4, null);
  assert.equal(conflictingIfscVsName.source, 'ambiguous');

  const conflictingNames = extractIssuerAccountHints({
    filename: 'statement.pdf',
    headerText: 'HDFC Bank\nICICI Bank\nACCOUNT NO : 10071749316',
  });
  assert.equal(conflictingNames.bankName, null);
  assert.equal(conflictingNames.last4, null);
  assert.equal(conflictingNames.source, 'ambiguous');
}

// 7. Render-time resolution neutralizes poisoned legacy metadata on existing uploads
{
  // Legacy IDFC statement poisoned with HDFC ••••4633
  const legacyIdfc = resolveStatementDetectedAccount({
    filename: 'IDFCFIRSTBankstatement_10071749316.pdf',
    metadata: {
      detected_bank_name: 'HDFC',
      detected_account_last4: '4633',
    },
  });
  assert.deepEqual(legacyIdfc, { bankName: 'IDFC FIRST', last4: null });

  // Legacy generic filename with no header metadata hides banner instead of showing untrusted legacy guess
  const legacyGeneric = resolveStatementDetectedAccount({
    filename: 'statement.pdf',
    metadata: {
      detected_bank_name: 'HDFC',
      detected_account_last4: '4633',
    },
  });
  assert.deepEqual(legacyGeneric, { bankName: null, last4: null });

  // Version 2 metadata is trusted as persisted
  const v2 = resolveStatementDetectedAccount({
    filename: 'statement.pdf',
    metadata: {
      detected_bank_version: DETECTED_ACCOUNT_VERSION,
      detected_bank_name: 'IDFC FIRST',
      detected_account_last4: '9316',
    },
  });
  assert.deepEqual(v2, { bankName: 'IDFC FIRST', last4: '9316' });
}

console.log('bank-account-detection: all assertions passed');
