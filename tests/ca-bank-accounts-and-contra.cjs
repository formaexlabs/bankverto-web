const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');

function compile(file, mocks = {}) {
  const filename = path.resolve(file);
  const m = new Module(filename, module);
  m.filename = filename;
  m.paths = module.paths;
  const req = m.require.bind(m);
  m.require = (name) => {
    if (name in mocks) return mocks[name];
    if (name.startsWith('.')) {
      const target = path.resolve(path.dirname(filename), name.endsWith('.ts') ? name : `${name}.ts`);
      return compile(target, mocks);
    }
    return req(name);
  };
  const transpiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  });
  m._compile(transpiled.outputText, filename);
  return m.exports;
}

const workspaceId = '10000000-0000-4000-8000-000000000001';
const clientId = '10000000-0000-4000-8000-000000000002';

const accounts = [
  {
    id: 'acc-current',
    workspace_id: workspaceId,
    client_id: clientId,
    bank_name: 'Synthetic Bank A',
    account_number_last4: '4321',
    ifsc_code: 'SYNA0001234',
    account_type: 'current',
    tally_ledger_name: 'Synthetic Bank A - Current A/c',
    tally_group: 'Bank Accounts',
    currency: 'INR',
    opening_balance: 100000,
  },
  {
    id: 'acc-od',
    workspace_id: workspaceId,
    client_id: clientId,
    bank_name: 'Synthetic Bank B',
    account_number_last4: '8765',
    ifsc_code: 'SYNB0005678',
    account_type: 'od_cc',
    tally_ledger_name: 'Synthetic Bank B - OD A/c',
    tally_group: 'Bank OD A/c',
    currency: 'INR',
    opening_balance: -50000,
  },
];

// 1. Pure contra auto-pairing helper behavior
const { findContraPairs } = compile('lib/ca-contra-pairing.ts', {
  './decimal-format': compile('lib/decimal-format.ts'),
});

// Fewer than 2 registered accounts cannot pair
assert.deepEqual(
  findContraPairs(
    [
      { id: 't1', document_id: 'd1', bank_account_id: 'acc-current', transaction_date: '2026-12-01', amount: '25000.00', direction: 'debit', merchant_raw: null, description: 'NEFT SELF 8765' },
      { id: 't2', document_id: 'd2', bank_account_id: 'acc-od', transaction_date: '2026-12-01', amount: '25000.00', direction: 'credit', merchant_raw: null, description: 'NEFT FROM 4321' },
    ],
    [accounts[0]],
  ),
  [],
);

// Pairs debit on Current -> credit on OD/CC when both accounts exist and are bound
const pairs = findContraPairs(
  [
    { id: 'd-ok', document_id: 'doc-1', bank_account_id: 'acc-current', transaction_date: '2026-12-01', amount: '25000.00', direction: 'debit', merchant_raw: null, description: 'NEFT TO 8765' },
    { id: 'c-ok', document_id: 'doc-2', bank_account_id: 'acc-od', transaction_date: '2026-12-02', amount: '25000.00', direction: 'credit', merchant_raw: null, description: 'NEFT FROM 4321' },
    // Must be skipped: already paired
    { id: 'd-paired', document_id: 'doc-1', bank_account_id: 'acc-current', transaction_date: '2026-12-03', amount: '10000.00', direction: 'debit', merchant_raw: null, description: 'IMPS SELF', paired_transaction_id: 'existing-pair' },
    { id: 'c-paired', document_id: 'doc-2', bank_account_id: 'acc-od', transaction_date: '2026-12-03', amount: '10000.00', direction: 'credit', merchant_raw: null, description: 'IMPS SELF' },
    // Must be skipped: already exported
    { id: 'd-exp', document_id: 'doc-1', bank_account_id: 'acc-current', transaction_date: '2026-12-04', amount: '15000.00', direction: 'debit', merchant_raw: null, description: 'RTGS SELF', exported_at: '2026-12-05T00:00:00Z' },
    { id: 'c-exp', document_id: 'doc-2', bank_account_id: 'acc-od', transaction_date: '2026-12-04', amount: '15000.00', direction: 'credit', merchant_raw: null, description: 'RTGS SELF' },
  ],
  accounts,
);

assert.equal(pairs.length, 1);
assert.equal(pairs[0].debitTxId, 'd-ok');
assert.equal(pairs[0].creditTxId, 'c-ok');
assert.equal(pairs[0].fromAccountId, 'acc-current');
assert.equal(pairs[0].toAccountId, 'acc-od');
assert.equal(pairs[0].fromLedger, 'Synthetic Bank A - Current A/c');
assert.equal(pairs[0].toLedger, 'Synthetic Bank B - OD A/c');
assert.equal(pairs[0].amount, '25000');

// 2. Statement-to-account matching helper
const { matchBankAccountForStatement } = compile('lib/ca-bank-accounts.ts', {
  './fy-statement-coverage': { coverageReport: () => ({ accounts: [], bridges: [] }), financialYearStart: () => 2026 },
  './account-statement-health': { accountStatementHealth: () => ({ balance: null, missingMonths: [] }) },
  './statement-evidence': { statementBalanceEvidence: () => ({}) },
});

assert.equal(matchBankAccountForStatement(accounts, { ifsc: 'SYNB0005678' })?.id, 'acc-od');
assert.equal(matchBankAccountForStatement(accounts, { accountLast4: '00004321' })?.id, 'acc-current');
assert.equal(matchBankAccountForStatement(accounts, { filename: 'stmt-8765-dec.pdf' })?.id, 'acc-od');
assert.equal(matchBankAccountForStatement(accounts, { filename: 'stmt_8765_dec.pdf' })?.id, 'acc-od');
assert.equal(matchBankAccountForStatement(accounts, { filename: 'HDFC8765.pdf' })?.id, 'acc-od');
assert.equal(matchBankAccountForStatement(accounts, { filename: 'stmt_18765_dec.pdf' }), null);
assert.equal(matchBankAccountForStatement(accounts, { bankName: 'Synthetic Bank A' })?.id, 'acc-current');
assert.equal(matchBankAccountForStatement(accounts, { filename: 'generic_statement.pdf' }), null);

// 3. UI & Invoices contract checks
const cardSrc = fs.readFileSync('app/(app)/ca/clients/[id]/CAClientBankAccountsCard.tsx', 'utf8');
assert(cardSrc.includes('/api/ca/clients/') && cardSrc.includes('/bank-accounts?workspaceId='), 'uses existing bank-accounts endpoint with workspaceId');
assert(!cardSrc.includes('method: "PATCH"') && !cardSrc.includes('method: "PUT"'), 'does not call unsupported PATCH/PUT methods');
assert(cardSrc.includes('value="current"') && cardSrc.includes('value="savings"') && cardSrc.includes('value="od_cc"') && cardSrc.includes('value="escrow"'), 'exposes all schema account types');
assert(cardSrc.includes('canManage') && cardSrc.includes('Read-only'), 'aligns UI mutating controls with API manager guard');
assert(cardSrc.includes('code === "plan_required"') && cardSrc.includes('billingDestination("ca", workspaceId, "plans")'), 'renders clear plan-upgrade banner on 403 plan_required');
assert(cardSrc.includes('openingRaw === "" ? null : Number(openingRaw)'), 'blank opening_balance submits null');

const partsSrc = fs.readFileSync('app/(app)/ca/clients/[id]/CAClientWorkspaceParts.tsx', 'utf8');
assert(!partsSrc.includes('GSTR-2B invoices uploaded yet'), 'no stale GSTR-2B invoice upload claim remains');
assert(partsSrc.includes('invoiceCount > 0'), 'empty Invoices tab is hidden when no invoices exist');

const reconSrc = fs.readFileSync('app/(app)/ca/clients/[id]/reconciliation/ReconciliationHubClient.tsx', 'utf8');
assert(!reconSrc.includes('No invoices uploaded for this client yet.'), 'reconciliation empty text does not falsely claim invoice upload');

console.log('PASS synthetic CA bank account registry, contra auto-pairing, and invoices cleanup');
