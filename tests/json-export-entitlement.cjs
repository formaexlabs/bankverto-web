const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

const routeSource = fs.readFileSync('app/api/export/json/route.ts', 'utf8');
assert(routeSource.includes("exportData(request,'json_export'"), 'JSON export route must pass json_export to match live billing_plans.features and snapshot RPCs');
assert(fs.readFileSync('app/components/ExportControls.tsx', 'utf8').includes('<option value="json">JSON</option>'), 'ExportControls exposes JSON format');

// Verify exportData denies Free/Plus/CA Free and allows Personal Pro / paid CA plans.
const requestSource = fs.readFileSync('lib/exports/request.ts', 'utf8');
function loadExportData(allowedFeatures) {
  const m = new Module('lib/exports/request.ts', module);
  m.filename = 'lib/exports/request.ts';
  m.paths = module.paths;
  const original = m.require.bind(m);
  m.require = (name) => {
    if (name === '../supabase/server') {
      return {
        createClient: async () => ({
          auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
          from: () => ({
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({ data: { id: 'ws-personal' } }),
                    }),
                  }),
                }),
              }),
            }),
          }),
          rpc: async (fn, args) => {
            if (fn === 'get_user_ca_workspaces') return { data: [{ workspace_id: 'ws-ca', role: 'owner', client_id: null }], error: null };
            if (fn === 'has_plan_feature') return { data: allowedFeatures.includes(args.p_feature_key), error: null };
            if (fn === 'consume_api_quota') return { data: true, error: null };
            if (fn === 'export_transaction_snapshot') return { data: [], error: null };
            return { data: null, error: null };
          },
        }),
      };
    }
    if (name === '../ca-workspace-request') return { requestedCAWorkspace: () => null };
    if (name === '../transaction-filters') return { validCalendarDate: () => true };
    if (name === './rows') {
      return {
        exportHeaders: ['date'],
        normalizeChronologicalSnapshot: (rows) => rows,
        resolveExportDateBasis: () => 'posting',
        transactionExportRow: (r) => [r],
      };
    }
    return original(name);
  };
  m._compile(ts.transpileModule(requestSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, m.filename);
  return m.exports.exportData;
}

(async () => {
  const deniedPlans = [
    ['personal_free', false, ['csv_export', 'xlsx_export']],
    ['personal_plus', false, ['csv_export', 'xlsx_export']],
    ['ca_free', true, ['csv_export', 'xlsx_export']],
  ];
  for (const [plan, ca, feats] of deniedPlans) {
    const res = await loadExportData(feats)(new Request('https://example.test/api/export/json'), 'json_export', ca);
    assert.equal(res.status, 403, `${plan} must be denied JSON export`);
  }
  const allowedPlans = [
    ['personal_pro', false, ['csv_export', 'xlsx_export', 'json_export']],
    ['personal_pro_annual', false, ['csv_export', 'xlsx_export', 'json_export']],
    ['ca_solo', true, ['csv_export', 'xlsx_export', 'json_export']],
    ['ca_practice', true, ['csv_export', 'xlsx_export', 'json_export']],
    ['ca_firm', true, ['csv_export', 'xlsx_export', 'json_export']],
  ];
  for (const [plan, ca, feats] of allowedPlans) {
    const res = await loadExportData(feats)(new Request('https://example.test/api/export/json'), 'json_export', ca);
    assert(!('error' in res), `${plan} must be allowed JSON export`);
  }
  console.log('PASS JSON export denies Free/Plus/CA Free and allows Personal Pro and paid CA plans via json_export');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
