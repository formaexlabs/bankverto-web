const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { NextRequest, NextResponse } = require('next/server');
const { randomUUID } = require('node:crypto');

const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');

// Same resolution rules as tests/processing-dispatch.cjs: "@/" aliases, relative paths, and
// .ts/.tsx/.mjs/.js/.json or index files, so route imports never fail with MODULE_NOT_FOUND.
function resolveTsModule(specifier, fromFile) {
  const base = specifier.startsWith('@/')
    ? path.resolve(repoRoot, specifier.slice(2))
    : specifier.startsWith('./') || specifier.startsWith('../')
      ? path.resolve(path.dirname(fromFile), specifier)
      : null;
  if (!base) return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}.js`, `${base}.json`,
    path.join(base, 'index.ts'), path.join(base, 'index.tsx'), path.join(base, 'index.js')]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function compile(filePath, overrides = {}, cache = new Map()) {
  const filename = path.resolve(filePath);
  if (cache.has(filename)) return cache.get(filename);
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = mod.require.bind(mod);
  mod.require = (name) => {
    if (Object.hasOwn(overrides, name)) return overrides[name];
    const resolved = resolveTsModule(name, filename);
    if (resolved) {
      if (resolved.endsWith('.ts') || resolved.endsWith('.tsx')) return compile(resolved, overrides, cache);
      return originalRequire(resolved);
    }
    return originalRequire(name);
  };
  cache.set(filename, mod.exports);
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
  cache.set(filename, mod.exports);
  return mod.exports;
}

async function run() {
  // 1. Personal financial account matching
  const personalAccounts = compile('lib/personal-accounts.ts');
  const candidates = [
    { id: 'acc-hdfc', name: 'HDFC Savings', institution: 'HDFC Bank', account_type: 'bank', currency: 'INR', active: true, last4: '4321' },
    { id: 'acc-icici', name: 'ICICI Salary', institution: 'ICICI Bank', account_type: 'bank', currency: 'INR', active: true, last4: '9988' },
  ];
  assert.equal(
    personalAccounts.matchPersonalFinancialAccount(candidates, {
      headerText: 'HDFC BANK LTD Account XX4321 Statement',
      currency: 'INR',
    })?.id,
    'acc-hdfc',
  );
  assert.equal(
    personalAccounts.matchPersonalFinancialAccount(
      [
        { id: 'acc-1', name: 'HDFC 1', institution: 'HDFC Bank', account_type: 'bank', currency: 'INR', active: true, last4: '4321' },
        { id: 'acc-2', name: 'HDFC 2', institution: 'HDFC Bank', account_type: 'bank', currency: 'INR', active: true, last4: '4321' },
      ],
      { headerText: 'HDFC Bank XX4321', currency: 'INR' },
    ),
    null,
    'ambiguous duplicate account match must return null',
  );
  assert.equal(
    personalAccounts.matchPersonalFinancialAccount(candidates, {
      headerText: 'HDFC Bank XX4321',
      currency: 'USD',
    }),
    null,
    'mismatched currency must not auto-match',
  );
  console.log('PASS personal account unambiguous matching');

  // 2. Subscription counterparty normalization & insight merging
  const subNorm = compile('lib/subscription-normalization.ts');
  assert.deepEqual(subNorm.normalizeSubscriptionCounterparty('UPI Payment To Netflix India.com'), {
    canonicalKey: 'NETFLIX_INDIA',
    displayName: 'Netflix India',
  });
  assert.deepEqual(subNorm.normalizeSubscriptionCounterparty('Card Payment To Netflix.com (netflix@okaxis)'), {
    canonicalKey: 'NETFLIX',
    displayName: 'Netflix',
  });
  assert.deepEqual(subNorm.normalizeSubscriptionCounterparty('AutoPay Mandate Spotify.in'), {
    canonicalKey: 'SPOTIFY',
    displayName: 'Spotify',
  });
  const merged = subNorm.mergeSubscriptionInsights([
    {
      merchant_name: 'UPI Payment To Netflix.com',
      currency: 'INR',
      transaction_count: 2,
      average_amount: 649,
      min_amount: 649,
      max_amount: 649,
      latest_amount: 649,
      previous_amount: 649,
      latest_date: '2026-01-15',
      previous_date: '2025-12-15',
      interval_days: 30,
      is_subscription: true,
      is_recurring: true,
    },
    {
      merchant_name: 'Card Payment To Netflix',
      currency: 'INR',
      transaction_count: 2,
      average_amount: 649,
      min_amount: 649,
      max_amount: 649,
      latest_amount: 649,
      previous_amount: 649,
      latest_date: '2026-02-15',
      previous_date: '2026-01-15',
      interval_days: 30,
      is_subscription: true,
      is_recurring: true,
    },
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].merchant_name, 'Netflix');
  assert.equal(merged[0].transaction_count, 4);
  assert.equal(merged[0].latest_date, '2026-02-15');
  console.log('PASS subscription counterparty normalization and insight merging');

  // 3. CA contra pairing 0-3 business day window
  const contra = compile('lib/ca-contra-pairing.ts', {
    './decimal-format': compile('lib/decimal-format.ts'),
  });
  // Friday 2026-12-04 -> Tuesday 2026-12-08 = 2 business days (Mon, Tue)
  assert.equal(contra.businessDaysBetween('2026-12-04', '2026-12-08'), 2);
  // Friday 2026-12-04 -> Wednesday 2026-12-09 = 3 business days
  assert.equal(contra.businessDaysBetween('2026-12-04', '2026-12-09'), 3);
  // Friday 2026-12-04 -> Thursday 2026-12-10 = 4 business days
  assert.equal(contra.businessDaysBetween('2026-12-04', '2026-12-10'), 4);
  const caAccounts = [
    { id: 'bank-a', bank_name: 'HDFC Bank', account_number_last4: '1111', tally_ledger_name: 'HDFC Bank A/c' },
    { id: 'bank-b', bank_name: 'ICICI Bank', account_number_last4: '2222', tally_ledger_name: 'ICICI Bank A/c' },
  ];
  const pairsWithinWindow = contra.findContraPairs(
    [
      { id: 'd1', bank_account_id: 'bank-a', document_id: 'doc-1', transaction_date: '2026-12-04', amount: '50000.00', direction: 'debit', merchant_raw: null, description: 'NEFT Transfer to ICICI', bank_reference: 'UTR999111' },
      { id: 'c-near', bank_account_id: 'bank-b', document_id: 'doc-2', transaction_date: '2026-12-08', amount: '50000.00', direction: 'credit', merchant_raw: null, description: 'NEFT Received', bank_reference: 'UTR999111' },
      { id: 'c-too-late', bank_account_id: 'bank-b', document_id: 'doc-2', transaction_date: '2026-12-10', amount: '50000.00', direction: 'credit', merchant_raw: null, description: 'NEFT Received', bank_reference: null },
    ],
    caAccounts,
  );
  assert.equal(pairsWithinWindow.length, 1);
  assert.equal(pairsWithinWindow[0].creditTxId, 'c-near');
  assert.equal(pairsWithinWindow[0].businessDaysDiff, 2);
  const rejectedLate = contra.findContraPairs(
    [
      { id: 'd1', bank_account_id: 'bank-a', document_id: 'doc-1', transaction_date: '2026-12-04', amount: '50000.00', direction: 'debit', merchant_raw: null, description: 'NEFT Transfer', bank_reference: null },
      { id: 'c-too-late', bank_account_id: 'bank-b', document_id: 'doc-2', transaction_date: '2026-12-10', amount: '50000.00', direction: 'credit', merchant_raw: null, description: 'NEFT Received', bank_reference: null },
    ],
    caAccounts,
  );
  assert.equal(rejectedLate.length, 0);
  console.log('PASS CA contra pairing 0-3 business day window');

  // 4. Tally XML escaping & debit/credit sign rules
  const accounting = compile('lib/accounting.ts', {
    './decimal-format': compile('lib/decimal-format.ts'),
    './transaction-meaning': compile('lib/transaction-meaning.ts'),
    './transaction-filters': compile('lib/transaction-filters.ts'),
  });
  const prepared = accounting.prepareVouchers(
    [
      {
        id: 'tx-1',
        transaction_date: '2026-12-01',
        amount: '1500.50',
        direction: 'debit',
        currency: 'INR',
        merchant_name: 'Shah & Sons <Retail>',
        description: 'Paid to "Shah & Sons" \'Inv #1\'',
        bank_reference: 'UTR<123>&"4"\'5\'',
        ledger_account: 'Shah & Sons <Retail>',
        review_required: false,
        category_review_required: false,
        merchant_name_incomplete: false,
        voucher_type_override: 'Payment',
      },
      {
        id: 'tx-2',
        transaction_date: '2026-12-02',
        amount: '2500.00',
        direction: 'credit',
        currency: 'INR',
        merchant_name: 'Acme <Corp>',
        description: 'Receipt',
        bank_reference: null,
        ledger_account: 'Acme <Corp>',
        review_required: false,
        category_review_required: false,
        merchant_name_incomplete: false,
        voucher_type_override: 'Receipt',
      },
      {
        id: 'tx-3',
        transaction_date: '2026-12-03',
        amount: '10000.00',
        direction: 'debit',
        currency: 'INR',
        merchant_name: 'HDFC Transfer',
        description: 'Self transfer',
        bank_reference: null,
        review_required: false,
        category_review_required: false,
        merchant_name_incomplete: false,
        voucher_type_override: 'Contra',
        ledger_account: 'Petty Cash & Till',
      },
    ],
    'HDFC & Co <Bank>',
  );
  assert.equal(prepared.issues.length, 0);
  const xml = accounting.tallyXml(prepared.vouchers, 'Mehta & "Co" <LLP>');
  assert(!xml.includes('Shah & Sons <Retail>'), 'raw unescaped ampersand/brackets must not appear in XML');
  assert(xml.includes('Shah &amp; Sons &lt;Retail&gt;'));
  assert(xml.includes('UTR&lt;123&gt;&amp;&quot;4&quot;&apos;5&apos;'));
  assert(xml.includes('HDFC &amp; Co &lt;Bank&gt;'));
  assert(xml.includes('Mehta &amp; &quot;Co&quot; &lt;LLP&gt;'));
  assert(xml.includes('<VOUCHERTYPENAME>Payment</VOUCHERTYPENAME>'));
  assert(xml.includes('<VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME>'));
  assert(xml.includes('<VOUCHERTYPENAME>Contra</VOUCHERTYPENAME>'));
  assert(xml.includes('<ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><ISPARTYLEDGER>Yes</ISPARTYLEDGER><AMOUNT>-1500.50</AMOUNT>'));
  assert(xml.includes('<ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><ISPARTYLEDGER>Yes</ISPARTYLEDGER><AMOUNT>2500.00</AMOUNT>'));
  assert(xml.includes('<ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><ISPARTYLEDGER>No</ISPARTYLEDGER><AMOUNT>-2500.00</AMOUNT>'));
  assert(xml.includes('<ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><ISPARTYLEDGER>No</ISPARTYLEDGER><AMOUNT>-10000.00</AMOUNT>'));
  assert.equal(accounting.roundPaise(10.005), 10.01);
  assert.equal(accounting.roundPaise(199.9949), 199.99);

  // 4b. Contra pair deduplication: emits single Contra (Dr dest bank, Cr source bank) and enforces Bank/Cash group
  const contraPair = accounting.prepareVouchers(
    [
      {
        id: 'contra-cr',
        transaction_date: '2026-12-04',
        amount: '5000.00',
        direction: 'credit',
        currency: 'INR',
        merchant_raw: 'Transfer from HDFC to ICICI',
        contra_pair_id: 'pair-1',
        bank_ledger: 'ICICI Current',
        paired_bank_ledger: 'HDFC Current',
        source_bank_ledger: 'HDFC Current',
        destination_bank_ledger: 'ICICI Current',
        review_required: false,
        category_review_required: false,
        merchant_name_incomplete: false,
      },
      {
        id: 'contra-dr',
        transaction_date: '2026-12-04',
        amount: '5000.00',
        direction: 'debit',
        currency: 'INR',
        merchant_raw: 'Transfer from HDFC to ICICI',
        contra_pair_id: 'pair-1',
        bank_ledger: 'HDFC Current',
        paired_bank_ledger: 'ICICI Current',
        source_bank_ledger: 'HDFC Current',
        destination_bank_ledger: 'ICICI Current',
        review_required: false,
        category_review_required: false,
        merchant_name_incomplete: false,
      },
    ],
    'HDFC Current',
    {
      ledgers: [
        { name: 'HDFC Current', group: 'Bank Accounts' },
        { name: 'ICICI Current', group: 'Bank Accounts' },
        { name: 'Office Expense', group: 'Indirect Expenses' },
      ],
    },
  );
  assert.equal(contraPair.issues.length, 0);
  assert.equal(contraPair.vouchers.length, 1, 'contra pair must emit one Contra voucher, never two');
  assert.equal(contraPair.vouchers[0].type, 'Contra');
  assert.deepEqual(
    contraPair.vouchers[0].entries.map((e) => [e.ledger, e.amount, e.debit]),
    [
      ['ICICI Current', '-5000.00', true],
      ['HDFC Current', '5000.00', false],
    ],
  );
  const badContraGroup = accounting.prepareVouchers(
    [
      {
        id: 'contra-bad',
        transaction_date: '2026-12-04',
        amount: '500.00',
        direction: 'debit',
        currency: 'INR',
        merchant_raw: 'Invalid contra to expense',
        contra_pair_id: 'pair-bad',
        source_bank_ledger: 'HDFC Current',
        destination_bank_ledger: 'Office Expense',
        review_required: false,
        category_review_required: false,
        merchant_name_incomplete: false,
      },
    ],
    'HDFC Current',
    {
      ledgers: [
        { name: 'HDFC Current', group: 'Bank Accounts' },
        { name: 'Office Expense', group: 'Indirect Expenses' },
      ],
    },
  );
  assert.equal(badContraGroup.issues.length, 1);
  console.log('PASS Tally XML strict escaping, paise rounding, contra deduplication and Bank/Cash validation');

  // 5. Tally export route requires bank ledger when profile & bound account are both empty
  const exportRoute = compile('app/api/export/tally/route.ts', {
    'next/server': { NextResponse },
    '@/lib/workflow-context': {
      UUID: /^[0-9a-f-]{36}$/i,
      workflowContext: async () => ({
        ca: true,
        clientId: 'client-1',
        workspaceId: 'ws-1',
        user: { id: 'user-1' },
        s: {
          rpc: async (name) => (name === 'has_plan_feature' ? { data: true, error: null } : { data: null, error: null }),
          from: (table) => ({
            select: () => ({
              eq: function () { return this; },
              maybeSingle: async () =>
                table === 'documents'
                  ? { data: { id: '00000000-0000-4000-8000-000000000001', status: 'completed', bank_account_id: null, statement_metadata: null }, error: null }
                  : { data: { company: 'Test Co', bank_ledger: '', suspense_ledger: 'Suspense A/c', ledgers: [] }, error: null },
            }),
          }),
        },
      }),
    },
    '@/lib/accounting': accounting,
    '../../../../lib/ca-invoice-bills': { attachInvoiceBillAllocations: async (_s, _ws, rows) => rows },
    '@/lib/tally-masters': { missingTallyMasters: () => ({ names: [], groups: [] }), tallyMasterXml: () => '' },
    '@/lib/transaction-meaning': { transactionMeaning: () => ({ label: '', reason: '', source: 'none' }) },
    '@/lib/audit': { recordAudit: async () => undefined },
  });
  const missingBankRes = await exportRoute.POST(
    new Request('https://bankverto.invalid/api/export/tally', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentId: '00000000-0000-4000-8000-000000000001', bankLedger: '' }),
    }),
  );
  assert.equal(missingBankRes.status, 400);
  const missingBankBody = await missingBankRes.json();
  assert.equal(missingBankBody.code, 'bank_ledger_required');
  console.log('PASS Tally export validates non-empty bank ledger');

  // 6. CA rules retroactive backfill on POST and PATCH
  const rpcCalls = [];
  const rulesRoute = compile('app/api/ca/rules/route.ts', {
    'next/server': { NextResponse },
    '@/lib/request-validation': compile('lib/request-validation.ts'),
    '@/lib/ca-workspace-request': { requestedCAWorkspace: () => null },
    '@/lib/rule-preview': { literalRuleMatch: () => false, conflictingRule: () => null },
    '@/lib/audit': { recordAudit: async () => undefined },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
        rpc: async (name, args) => {
          rpcCalls.push({ name, args });
          if (name === 'get_user_ca_workspaces') return { data: [{ workspace_id: 'ws-1', role: 'owner' }], error: null };
          if (name === 'has_plan_feature') return { data: true, error: null };
          if (name === 'apply_ca_rule_to_unreviewed_counts') return { data: { updated: 3, matched: 5, conflicts: 1 }, error: null };
          return { data: null, error: null };
        },
        from: () => ({
          select: () => ({
            eq: function () { return this; },
            or: function () { return this; },
            maybeSingle: async () => ({ data: { id: 'cat-1' }, error: null }),
          }),
          insert: () => ({
            select: () => ({
              single: async () => ({
                data: {
                  id: '00000000-0000-4000-8000-000000000099',
                  name: 'AWS Hosting',
                  pattern: 'aws',
                  merchant_name: null,
                  category_id: null,
                  enabled: true,
                  ledger_account: 'Cloud Hosting',
                  voucher_type_override: null,
                },
                error: null,
              }),
            }),
          }),
          update: () => ({
            eq: function () { return this; },
            select: () => ({
              maybeSingle: async () => ({
                data: {
                  id: '00000000-0000-4000-8000-000000000099',
                  name: 'AWS Hosting',
                  pattern: 'aws',
                  merchant_name: null,
                  category_id: null,
                  enabled: true,
                  ledger_account: 'Cloud Hosting',
                  voucher_type_override: null,
                },
                error: null,
              }),
            }),
          }),
        }),
      }),
    },
  });
  const createRuleRes = await rulesRoute.POST(
    new Request('https://bankverto.invalid/api/ca/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: '00000000-0000-4000-8000-000000000010',
        name: 'AWS Hosting',
        pattern: 'aws',
        ledgerAccount: 'Cloud Hosting',
      }),
    }),
  );
  assert.equal(createRuleRes.status, 200);
  const createRuleBody = await createRuleRes.json();
  assert.equal(createRuleBody.swept, 3);
  assert.equal(createRuleBody.matched, 5);
  assert.equal(createRuleBody.conflicts, 1);
  assert(rpcCalls.some((c) => c.name === 'apply_ca_rule_to_unreviewed_counts' && c.args.p_client_id === '00000000-0000-4000-8000-000000000010'));
  console.log('PASS CA rules retroactively apply to unreviewed transactions on create');

  // 7. ProcessingStatus render & checkpointLabel >= 24h & password expired copy
  const errorsHelper = compile('lib/processing-errors.ts');
  const ProcessingStatus = compile('app/components/ProcessingStatus.tsx', {
    '@/lib/enrichment-progress': compile('lib/enrichment-progress.ts'),
    '@/lib/processing-errors': errorsHelper,
    '@/lib/browser-clock': { useBrowserClock: () => Date.parse('2026-12-04T00:00:00Z') },
    './WorkspaceTasks.module.css': {},
  }).default;
  const oldTime = '2026-12-01T00:00:00Z';
  const activeStatusHtml = renderToStaticMarkup(
    React.createElement(ProcessingStatus, {
      stage: 'extracting',
      status: 'processing',
      progress: 40,
      attempts: 1,
      updatedAt: oldTime,
    }),
  );
  assert(activeStatusHtml.includes('Updated 3d ago'), 'checkpoint >= 24h formats as days ago');
  const statusHtml = renderToStaticMarkup(
    React.createElement(ProcessingStatus, {
      stage: 'failed',
      status: 'failed',
      progress: 0,
      attempts: 1,
      errorCode: 'recovery_window_expired',
      expiredFromErrorCode: 'password_required',
      updatedAt: oldTime,
    }),
  );
  assert(statusHtml.includes('password-protected PDF expired'), 'expired password copy preserved');
  console.log('PASS ProcessingStatus renders without render-phase setState and formats 24h+ ages');

  // 8. /auth/confirm GET styled page & Verifying lock script
  const confirmRoute = compile('app/auth/confirm/route.ts', {
    'next/server': { NextResponse },
    '@supabase/ssr': { createServerClient: () => ({ auth: {} }) },
    '@supabase/supabase-js': { isAuthSessionMissingError: () => false },
    '@/lib/navigation': compile('lib/navigation.ts'),
    '@/lib/request-body': compile('lib/request-body.ts'),
    '@/lib/supabase/cookie-options': { AUTH_COOKIE_OPTIONS: {} },
    '@/lib/supabase/service-fetch': { serviceFetch: () => undefined },
    '@/lib/transactional-mail': { scheduleTransactionalMail: async () => undefined },
    '@/lib/device-lock': { activateSingleDeviceSession: async () => undefined },
  });
  const confirmLanding = await confirmRoute.GET(
    new NextRequest('https://bankverto.com/auth/confirm?token_hash=' + 'a'.repeat(56) + '&type=signup'),
  );
  assert.equal(confirmLanding.status, 200);
  const confirmHtml = await confirmLanding.text();
  assert(confirmHtml.includes('#f7f6f2'));
  assert(confirmHtml.includes('Confirm your email address'));
  assert(confirmHtml.includes('Continue to Bankverto'));
  assert(confirmHtml.includes('Verifying\\u2026'));
  console.log('PASS /auth/confirm GET Bankverto styled card and double-tap protection');

  // 9. PGlite integration check for 20261213120031_polish_account_duplicates_subscriptions_ca_rules.sql
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table workspaces(id uuid primary key, owner_id uuid, workspace_type text, created_at timestamptz default now(), basic boolean default true, advanced boolean default true);
      create table financial_accounts(id uuid primary key, workspace_id uuid, name text, active boolean default true);
      create table ca_clients(id uuid primary key, workspace_id uuid, name text);
      create table documents(id uuid primary key, workspace_id uuid, financial_account_id uuid, status text default 'completed');
      create table categories(id uuid primary key, workspace_id uuid, name text, kind text, direction text, is_system boolean default false);
      create table transactions(
        id uuid primary key, workspace_id uuid, document_id uuid, transaction_date date, currency text, category_id uuid,
        amount numeric(20,4), direction text, merchant_name text, merchant_name_source text, merchant_name_confidence numeric,
        merchant_name_incomplete boolean default false, merchant_raw text, description text, transaction_type text,
        bank_reference text, statement_sequence integer, duplicate_candidate boolean not null default false,
        category_source text, category_confidence numeric, category_review_required boolean, category_rationale text,
        review_status text default 'unreviewed', review_required boolean default true,
        ca_voucher_type text, voucher_type text, exported_at timestamptz
      );
      create table transaction_links(debit_id uuid, credit_id uuid, kind text);
      create table user_subscription_suppressions(user_id uuid, merchant_pattern_key text);
      create table ca_rules(id uuid primary key, workspace_id uuid, category_id uuid, pattern text, merchant_name text, ledger_account text, voucher_type_override text, enabled boolean default true);
      create table client_documents(client_id uuid, document_id uuid, workspace_id uuid);
      create table document_review_signoffs(document_id uuid, reopened_at timestamptz);
      create table review_periods(workspace_id uuid, client_id uuid, period_start date, period_end date, reopened_at timestamptz);
      create table ca_transaction_tally_overrides(client_id uuid, transaction_id uuid, workspace_id uuid, ledger_account text, voucher_type_override text, updated_by uuid, updated_at timestamptz default now(), primary key(client_id, transaction_id));
      create table audit_logs(workspace_id uuid, actor_id uuid, action text, entity_type text, entity_id uuid, metadata jsonb);
      create function has_plan_feature(uid uuid, ws uuid, feature text) returns boolean language sql stable as $$select true$$;
      create function is_ca_workspace_manager(ws uuid) returns boolean language sql stable as $$select true$$;
      create or replace function public.personal_analytics(p_from date default null, p_to date default null, p_currency text default null) returns jsonb language sql stable as $$select '{}'::jsonb$$;
    `);
    const sql = fs.readFileSync(
      'database/supabase/migrations/20261213120031_polish_account_duplicates_subscriptions_ca_rules.sql',
      'utf8',
    );
    await db.exec(sql);

    const userId = randomUUID();
    const wsId = randomUUID();
    const accId = randomUUID();
    const doc1 = randomUUID();
    const doc2 = randomUUID();
    const clientId = randomUUID();
    const caWs = randomUUID();
    const caDoc = randomUUID();
    const catId = randomUUID();

    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
    await db.query("insert into workspaces(id, owner_id, workspace_type) values ($1, $2, 'personal'), ($3, $2, 'ca')", [wsId, userId, caWs]);
    await db.query("insert into ca_clients(id, workspace_id, name) values ($1, $2, 'Acme Client')", [clientId, caWs]);
    await db.query("insert into financial_accounts(id, workspace_id, name, active) values ($1, $2, 'HDFC', true)", [accId, wsId]);
    await db.query("insert into documents(id, workspace_id, financial_account_id, status) values ($1, $2, $3, 'completed'), ($4, $2, null, 'completed')", [doc1, wsId, accId, doc2]);
    await db.query("insert into categories(id, workspace_id, name, kind) values ($1, $2, 'Software', 'expense')", [catId, caWs]);

    // doc1 has one original debit + two valid identical coffees (checking 1-to-1 multiplicity!)
    const txA = randomUUID();
    const txCoffee1 = randomUUID();
    const txCoffee2 = randomUUID();
    await db.query(
      "insert into transactions(id, workspace_id, document_id, transaction_date, currency, amount, direction, merchant_name, bank_reference, statement_sequence) values ($1,$2,$3,'2026-12-01','INR',1200,'debit','UPI Payment To Netflix.com','UTR111',1), ($4,$2,$3,'2026-12-02','INR',250,'debit','Blue Tokai',null,2), ($5,$2,$3,'2026-12-02','INR',250,'debit','Blue Tokai',null,3)",
      [txA, wsId, doc1, txCoffee1, txCoffee2],
    );
    const txOverlapNetflix = randomUUID();
    const txUniqueSwiggy = randomUUID();
    await db.query(
      "insert into transactions(id, workspace_id, document_id, transaction_date, currency, amount, direction, merchant_name, bank_reference, statement_sequence) values ($1,$2,$3,'2026-12-01','INR',1200,'debit','Card Payment To Netflix','UTR111',1), ($4,$2,$3,'2026-12-03','INR',400,'debit','Swiggy','UTR222',2)",
      [txOverlapNetflix, wsId, doc2, txUniqueSwiggy],
    );

    // Assign doc2 -> accId via set_document_financial_account
    await db.query('select public.set_document_financial_account($1, $2)', [doc2, accId]);
    const txStates = (
      await db.query('select id, duplicate_candidate from transactions where document_id = $1', [doc2])
    ).rows;
    const mapStates = Object.fromEntries(txStates.map((r) => [r.id, r.duplicate_candidate]));
    assert.equal(mapStates[txOverlapNetflix], true, 'overlapping UTR transaction should be flagged duplicate_candidate');
    assert.equal(mapStates[txUniqueSwiggy], false, 'non-overlapping transaction must remain false');

    // Verify analytics excludes flagged duplicate
    const analytics = (await db.query("select public.personal_analytics_for_account($1, null, null, 'INR') as r", [accId])).rows[0].r;
    assert.equal(analytics.count, 4, 'count excludes the flagged duplicate row (4 instead of 5)');
    assert.equal(analytics.outflow, '2100.0000');

    // Verify CA rule retroactive backfill
    await db.query("insert into documents(id, workspace_id, status) values ($1, $2, 'completed')", [caDoc, caWs]);
    await db.query('insert into client_documents(client_id, document_id, workspace_id) values ($1, $2, $3)', [clientId, caDoc, caWs]);
    const caTxId = randomUUID();
    await db.query(
      "insert into transactions(id, workspace_id, document_id, transaction_date, currency, amount, direction, merchant_name, merchant_raw, description, review_status) values ($1,$2,$3,'2026-12-01','INR',5000,'debit','Amazon Web Services','AMAZON WEB SERVICES','AWS cloud invoice','unreviewed')",
      [caTxId, caWs, caDoc],
    );
    const ruleId = randomUUID();
    await db.query(
      "insert into ca_rules(id, workspace_id, category_id, pattern, ledger_account, voucher_type_override, enabled) values ($1,$2,$3,'amazon web services','Cloud Hosting Expense','Payment',true)",
      [ruleId, caWs, catId],
    );
    const swept = (await db.query('select public.apply_ca_rule_to_unreviewed($1, $2, $3) as n', [caWs, ruleId, clientId])).rows[0].n;
    assert.equal(swept, 1);
    const caTxAfter = (await db.query('select category_id, category_source, ca_voucher_type from transactions where id = $1', [caTxId])).rows[0];
    assert.equal(caTxAfter.category_id, catId);
    assert.equal(caTxAfter.category_source, 'workspace_rule');
    assert.equal(caTxAfter.ca_voucher_type, 'Payment');
    const overrideRow = (await db.query('select ledger_account, voucher_type_override from ca_transaction_tally_overrides where transaction_id = $1', [caTxId])).rows[0];
    assert.equal(overrideRow.ledger_account, 'Cloud Hosting Expense');
    assert.equal(overrideRow.voucher_type_override, 'Payment');
    console.log('PASS PGlite duplicate detection, analytics exclusion and CA rule retroactive backfill');
  } finally {
    await db.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
