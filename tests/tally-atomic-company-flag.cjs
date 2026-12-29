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

async function testContraAutoPairingAtomicRpc() {
  const { runContraAutoPairing } = compile('lib/ca-contra-pairing.ts', {
    './decimal-format': compile('lib/decimal-format.ts'),
  });

  const accounts = [
    {
      id: 'acc-1',
      workspace_id: workspaceId,
      client_id: clientId,
      bank_name: 'HDFC Bank',
      account_number_last4: '1111',
      tally_ledger_name: 'HDFC Bank - 1111',
    },
    {
      id: 'acc-2',
      workspace_id: workspaceId,
      client_id: clientId,
      bank_name: 'ICICI Bank',
      account_number_last4: '2222',
      tally_ledger_name: 'ICICI Bank - 2222',
    },
  ];
  const docs = [
    { id: 'doc-1', bank_account_id: 'acc-1' },
    { id: 'doc-2', bank_account_id: 'acc-2' },
  ];
  const txs = [
    {
      id: 'tx-debit-1',
      document_id: 'doc-1',
      transaction_date: '2026-11-10',
      amount: '5000.00',
      direction: 'debit',
      merchant_raw: 'NEFT SELF TRANSFER TO ICICI 2222',
      description: 'Transfer out',
      bank_reference: 'UTR123456789',
      voucher_type: null,
      paired_transaction_id: null,
      exported_at: null,
    },
    {
      id: 'tx-credit-1',
      document_id: 'doc-2',
      transaction_date: '2026-11-10',
      amount: '5000.00',
      direction: 'credit',
      merchant_raw: 'NEFT SELF TRANSFER FROM HDFC 1111',
      description: 'Transfer in',
      bank_reference: 'UTR123456789',
      voucher_type: null,
      paired_transaction_id: null,
      exported_at: null,
    },
  ];

  function makeDb(pairResult) {
    const rpcCalls = [];
    let updateCalls = 0;
    const db = {
      from(table) {
        const rows = table === 'ca_client_bank_accounts' ? accounts : table === 'documents' ? docs : table === 'transactions' ? txs : null;
        const chain = {
          select() { return chain; },
          eq() { return chain; },
          not() { return chain; },
          in() { return chain; },
          is() { return chain; },
          limit() { return Promise.resolve({ data: rows, error: null }); },
          maybeSingle() { return Promise.resolve({ data: table === 'ca_clients' ? { name: 'Synthetic Co' } : null, error: null }); },
          update() {
            updateCalls++;
            throw new Error(`Unexpected direct update on ${table}`);
          },
          then(resolve, reject) {
            return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
          },
        };
        return chain;
      },
      async rpc(name, args) {
        rpcCalls.push({ name, args });
        if (name === 'pair_ca_contra_transactions') return pairResult;
        return { data: null, error: null };
      },
    };
    return { db, rpcCalls, getUpdateCalls: () => updateCalls };
  }

  // Success path: single atomic RPC + 2 tally overrides, zero direct .update() calls
  const ok = makeDb({ data: 'pair-uuid', error: null });
  const okRes = await runContraAutoPairing(ok.db, workspaceId, clientId);
  assert.equal(okRes.pairedCount, 1);
  assert.equal(ok.getUpdateCalls(), 0);
  assert.equal(ok.rpcCalls.filter((c) => c.name === 'pair_ca_contra_transactions').length, 1);
  const pairCall = ok.rpcCalls.find((c) => c.name === 'pair_ca_contra_transactions');
  assert.equal(pairCall.args.p_workspace, workspaceId);
  assert.equal(pairCall.args.p_client, clientId);
  assert.equal(pairCall.args.p_debit_tx, 'tx-debit-1');
  assert.equal(pairCall.args.p_credit_tx, 'tx-credit-1');
  assert.match(pairCall.args.p_contra_pair_id, /^[0-9a-f-]{36}$/);
  assert.equal(ok.rpcCalls.filter((c) => c.name === 'set_ca_transaction_tally_override').length, 2);

  // Error path: RPC failure leaves zero overrides and pairedCount = 0
  const fail = makeDb({ data: null, error: { message: 'contra_pair_already_paired' } });
  const failRes = await runContraAutoPairing(fail.db, workspaceId, clientId);
  assert.equal(failRes.pairedCount, 0);
  assert.equal(failRes.pairs.length, 0);
  assert.equal(fail.getUpdateCalls(), 0);
  assert.equal(fail.rpcCalls.filter((c) => c.name === 'set_ca_transaction_tally_override').length, 0);
}

async function testTallyProfileRoute() {
  const rpcCalls = [];
  const selectedColumns = [];
  const mockSupabase = {
    from() {
      const chain = {
        select(cols) { selectedColumns.push(cols); return chain; },
        eq() { return chain; },
        maybeSingle: async () => ({
          data: {
            company: 'Synthetic Co',
            bank_ledger: 'Bank',
            suspense_ledger: 'Suspense A/c',
            ledgers: [],
            enforce_company_name: true,
          },
          error: null,
        }),
      };
      return chain;
    },
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      if (name === 'has_plan_feature') return { data: true, error: null };
      if (name === 'save_ca_tally_profile') return { data: null, error: null };
      throw new Error(`Unexpected RPC: ${name}`);
    },
  };

  const { GET, POST } = compile('app/api/ca/tally-profile/route.ts', {
    'next/server': require('next/server'),
    '@/lib/workflow-context': {
      workflowContext: async () => ({
        s: mockSupabase,
        user: { id: 'owner' },
        workspaceId,
        clientId,
        ca: true,
        manager: true,
      }),
    },
    '@/lib/tally-ledgers': {
      validateTallyLedgers: (ledgers) => ledgers ?? [],
    },
  });

  const getRes = await GET(new Request(`https://bankverto.com/api/ca/tally-profile?workspaceId=${workspaceId}&clientId=${clientId}`));
  assert.equal(getRes.status, 200);
  assert.match(selectedColumns[0], /enforce_company_name/);
  const getBody = await getRes.json();
  assert.equal(getBody.profile.enforce_company_name, true);

  const postReq = (body) =>
    POST(new Request(`https://bankverto.com/api/ca/tally-profile?workspaceId=${workspaceId}&clientId=${clientId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }));

  // Non-boolean enforceCompanyName rejected with 400
  const badRes = await postReq({
    company: 'Synthetic Co',
    bankLedger: 'Bank',
    suspenseLedger: 'Suspense A/c',
    ledgers: [],
    enforceCompanyName: 'yes',
  });
  assert.equal(badRes.status, 400);

  // Explicit true forwarded as p_enforce_company_name: true
  const trueRes = await postReq({
    company: 'Synthetic Co',
    bankLedger: 'Bank',
    suspenseLedger: 'Suspense A/c',
    ledgers: [],
    enforceCompanyName: true,
  });
  assert.equal(trueRes.status, 200);
  assert.equal(rpcCalls.at(-1).name, 'save_ca_tally_profile');
  assert.equal(rpcCalls.at(-1).args.p_enforce_company_name, true);

  // Omitted enforceCompanyName forwarded as null to preserve existing setting
  const omitRes = await postReq({
    company: 'Synthetic Co',
    bankLedger: 'Bank',
    suspenseLedger: 'Suspense A/c',
    ledgers: [],
  });
  assert.equal(omitRes.status, 200);
  assert.equal(rpcCalls.at(-1).name, 'save_ca_tally_profile');
  assert.equal(rpcCalls.at(-1).args.p_enforce_company_name, null);
}

function testMigrationSqlContract() {
  const migrationPath = path.resolve('database/supabase/migrations/20261229160000_tally_atomic_contra_and_company_flag.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  // Both functions declare SECURITY DEFINER and explicit empty search_path
  const secDefMatches = sql.match(/security definer/gi) || [];
  const searchPathMatches = sql.match(/set search_path = ''/gi) || [];
  assert.equal(secDefMatches.length, 2);
  assert.equal(searchPathMatches.length, 2);

  // Atomic contra RPC signature, feature gate, lock order, validations, and grants
  assert.match(sql, /create or replace function public\.pair_ca_contra_transactions\(/i);
  assert.match(sql, /has_plan_feature\(v_user, p_workspace, 'ca_contra_auto_pairing'\)/i);
  assert.match(sql, /contra_pair_id_in_use/);
  assert.doesNotMatch(sql, /select\s+t\.\*,[^;]*into/i);
  assert.match(sql, /from public\.documents d1[\s\S]*join public\.documents d2[\s\S]*bank_account_id/i);
  assert.match(sql, /is distinct from 'debit'/i);
  assert.match(sql, /is distinct from 'credit'/i);
  assert.match(sql, /contra_pair_same_document/);
  assert.match(sql, /contra_pair_same_account/);
  assert.match(sql, /v_debit\.amount is null/i);
  assert.match(sql, /v_credit\.amount is null/i);
  assert.match(sql, /abs\(v_debit\.amount\)\s*<=\s*0/i);
  assert.match(sql, /order by id\s+for update;/i);
  assert.match(sql, /contra_pair_access_denied/);
  assert.match(sql, /contra_pair_invalid_transactions/);
  assert.match(sql, /contra_pair_already_exported/);
  assert.match(sql, /contra_pair_already_paired/);
  assert.match(sql, /contra_pair_direction_mismatch/);
  assert.match(sql, /contra_pair_amount_mismatch/);
  assert.match(sql, /revoke all on function public\.pair_ca_contra_transactions\(uuid, uuid, uuid, uuid, uuid\) from public, anon;/i);
  assert.match(sql, /grant execute on function public\.pair_ca_contra_transactions\(uuid, uuid, uuid, uuid, uuid\) to authenticated, service_role;/i);

  // Old 6-arg overload dropped before creating 7-arg save_ca_tally_profile
  assert.match(sql, /drop function if exists public\.save_ca_tally_profile\(uuid, uuid, text, text, text, jsonb\);/i);
  assert.match(sql, /p_enforce_company_name boolean default null/i);
  assert.match(sql, /coalesce\(p_enforce_company_name, public\.ca_tally_profiles\.enforce_company_name\)/i);
  assert.match(sql, /revoke all on function public\.save_ca_tally_profile\(uuid, uuid, text, text, text, jsonb, boolean\) from public, anon;/i);
  assert.match(sql, /grant execute on function public\.save_ca_tally_profile\(uuid, uuid, text, text, text, jsonb, boolean\) to authenticated, service_role;/i);
  assert.match(sql, /notify pgrst, 'reload schema';/i);
}

(async () => {
  await testContraAutoPairingAtomicRpc();
  await testTallyProfileRoute();
  testMigrationSqlContract();
  console.log('PASS atomic Contra pairing RPC, tally-profile enforceCompanyName forwarding, and migration SQL contract');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
