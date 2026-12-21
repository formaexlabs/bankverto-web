import stylesheetContract from './stylesheet-contract.cjs';
const {styleSection}=stylesheetContract;
import fs from 'node:fs';
import assert from 'node:assert/strict';

const read=path=>fs.readFileSync(path,'utf8');
const migration=read('supabase/migrations/20261001053000_transaction_edit_rpc_and_api_surface_hardening.sql');
const teamMigration=read('supabase/migrations/20261001122000_ca_team_assignment_rpc.sql');
const defaultsMigration=read('supabase/migrations/20261001122500_secure_postgres_default_privileges.sql');
const auditPolicy=read('supabase/migrations/20261002191704_allow_scoped_audit_insert.sql');
const transactionPage=read('app/(app)/transactions/TransactionsView.tsx');
const transactionTable=read('app/(app)/transactions/TransactionTable.tsx');
const statementPage=read('app/(app)/statements/[id]/StatementDetail.tsx');
const upload=read('app/(app)/upload/UploadClient.tsx');
const nav=read('app/components/AppNav.tsx');
const audit=read('lib/audit.ts');
const confirmAction=read('app/components/ConfirmAction.tsx');
const refinements=styleSection('route-refinements.css');
const analytics=read('app/(app)/analytics/AnalyticsView.tsx');
const analyticsCss=styleSection('product-core-3.css');
const reviewAnalyticsMigration=read('supabase/migrations/20261003121500_fix_analytics_and_review_persistence.sql');
const reviewValidationMigration=read('supabase/migrations/20261003122000_fix_transaction_review_patch_validation.sql');
const featureTierMigration=read('supabase/migrations/20261003133000_feature_tier_enforcement.sql');
const assistantRoute=read('app/api/assistant/route.ts');
const budgetRoute=read('app/api/budgets/route.ts');
const portalPage=read('app/(app)/ca/portal/page.tsx');
const pricingCheckout=read('app/(public)/pricing/PricingCheckout.tsx');

assert.match(migration,/CREATE OR REPLACE FUNCTION public\.update_transaction_review/i);
assert.match(migration,/NOT public\.is_ca_workspace_manager\(v_tx\.workspace_id\)/i,'CA transaction edits must be manager-only');
assert.match(migration,/CREATE OR REPLACE FUNCTION public\.search_personal_transactions/i);
assert.match(migration,/SECURITY INVOKER[\s\S]*search_path = public/i,'full-ledger search should run with caller privileges');
assert.match(migration,/OR t\.category_review_required[\s\S]*OR t\.merchant_name_incomplete/i,'review search must include all review signals');
assert.match(migration,/GRANT INSERT, DELETE ON TABLE public\.workspace_invites TO authenticated/i,'invite grants must match RLS policies');
assert.doesNotMatch(migration,/record_workspace_audit/i,'generic audit writing must not be client-callable');
assert.match(audit,/import 'server-only'/,'audit helper must stay server-only');
assert.match(audit,/client\.auth\.getUser\(\)/,'audit writes must bind the authenticated actor');
assert.match(audit,/client\.from\('audit_logs'\)\.insert/,'audit writes must use the scoped session client');
assert.doesNotMatch(audit,/createAdminClient/,'audit logging must not require service-role configuration');
assert.match(auditPolicy,/actor_id\s*=\s*\(select auth\.uid\(\)\)/i,'audit RLS must bind actor_id to auth.uid');
assert.match(audit,/workspace_audit_unavailable/,'audit failures must remain isolated');
assert.match(migration,/CREATE POLICY bank_statements_select/i);
assert.match(migration,/public\.can_access_ca_document\(d\.id\)/i,'storage reads must respect CA document access');
assert.match(migration,/file_size_limit=26214400/i,'storage byte limit must match upload contract');
assert.match(migration,/DROP INDEX IF EXISTS public\.processing_chunks_job_idx/i,'duplicate processing index must be removed');
assert.match(migration,/transactions_workspace_ledger_order_idx/i);
assert.match(migration,/transactions_workspace_any_review_idx/i);
assert.match(teamMigration,/CREATE OR REPLACE FUNCTION public\.assign_ca_workspace_member_client/i);
assert.match(teamMigration,/NOT public\.is_ca_workspace_manager\(p_workspace_id\)/i,'team assignment must be manager scoped');
assert.match(teamMigration,/manager_assignment_denied/i,'manager rows must not be reassigned');
assert.match(teamMigration,/status='active'/i,'only active CA clients can be assigned');
assert.match(teamMigration,/REVOKE ALL ON FUNCTION public\.assign_ca_workspace_member_client/i);
assert.match(defaultsMigration,/ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public/);
assert.match(defaultsMigration,/REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated/);
assert.match(defaultsMigration,/REVOKE ALL ON TABLES FROM anon, authenticated/);
assert.match(defaultsMigration,/REVOKE ALL ON SEQUENCES FROM anon, authenticated/);

assert.match(transactionPage,/search_personal_transactions/,'transaction filters must query the full ledger');
assert.match(transactionPage,/Search covers all your transactions/);
assert.match(transactionTable,/row\.review_required\|\|row\.category_review_required\|\|row\.merchant_name_incomplete/);
assert.match(transactionTable,/readOnly\?:boolean/);
assert.match(transactionTable,/Save & mark reviewed/,'review action must save edits and review state together');
assert.match(transactionTable,/merchant_name:name,review_required:false/,'review confirmation must include the current merchant draft atomically');
assert.match(reviewAnalyticsMigration,/merchant_name_source=case when p_patch \? 'merchant_name' then 'manual'/i,'confirming an unchanged source name must clear incomplete-name review state');
assert.doesNotMatch(reviewValidationMigration,/jsonb_object_length/i,'review patch validation must use functions available on production Postgres');
assert.match(reviewValidationMigration,/not exists\(select 1 from jsonb_object_keys\(p_patch\)\)/i,'empty review patches must be rejected without unsupported jsonb helpers');
assert.match(reviewAnalyticsMigration,/s\.category_name not in \('Transfers','Investments','Cash & ATM','Refunds & Reversals'\)/i,'analytics spending must exclude non-spending movements');
assert.match(analytics,/Top spending counterparties/,'analytics must distinguish spending counterparties from all debit destinations');
assert.match(analytics,/Money out/i,'analytics must distinguish total outflow from spending');
assert.match(analyticsCss,/height:\s*var\(--inflow,\s*0%\)/,'monthly chart must apply computed inflow heights');
assert.match(analyticsCss,/width:\s*calc\(var\(--bar-scale,\s*0\)\s*\*\s*100%\)/,'ranking bars must use the computed proportional scale');
assert.match(featureTierMigration,/basic_budget_limit_reached/,'Free budget count must be enforced in the database');
assert.match(analytics,/annualizedSpending/,'Plus analytics must surface annualized spending');
assert.match(analytics,/Up to three most recent months with recorded transactions on Free/,'Free analytics must clearly expose reduced history depth');
assert.match(assistantRoute,/historyDays=longRange===true\?3650:advanced===true\?730:90/,'assistant history must be tier scoped');
assert.match(budgetRoute,/status:\s*410/,'retired budget API returns 410 Gone');
assert.match(portalPage,/p_feature_key:"client_portal"/,'client portal must be plan-gated server-side');
assert.doesNotMatch(pricingCheckout,/API access/i,'product UI must not advertise API access');
assert.match(statementPage,/readOnly=\{!canEditTransactions\|\|locked\}/,'CA client statement rows must render view-only');
assert.match(upload,/identify names/i,'upload flow must describe transaction naming without provider branding');
assert.doesNotMatch(upload,/upload-meta|upload-processing-info/,'the two annotated uploader texts are removed');
assert.match(read('app/components/public/PublicFooter.tsx'),/href="\/privacy"/,'the dedicated policy stays accessible through the footer');
const privacyPolicy=read('app/(public)/privacy/page.tsx');
assert.match(privacyPolicy,/Zero-Data-Retention AI Inference[\s\S]*Cloudflare Workers AI/,'the dedicated privacy policy describes the requested processing');
assert.doesNotMatch(upload,/Keep your original files\. We delete them/,'retention detail belongs on the privacy page');
assert.match(upload,/processingAcknowledged:true/,'explicit processing action retains its versioned server acknowledgement');
assert.doesNotMatch(upload,/NVIDIA|NIM|gpt-oss/i,'routine upload controls must not expose provider/model branding');
assert.match(nav,/document\.body\.style\.overflow="hidden"/,'open mobile navigation must not scroll the page behind it');
assert.match(confirmAction,/role="alertdialog"/);
assert.match(confirmAction,/querySelectorAll<HTMLElement>/,'confirmation dialog must trap keyboard focus');
assert.match(refinements,/\.mobile-card-table\s+td(?:\[data-label\])?::before\s*\{\s*content:\s*attr\(data-label\)/);
assert.match(read('app/components/WorkspaceCommand.module.css'),/env\(safe-area-inset-bottom\)/);

const mobileTables=[
 'app/(app)/accounts/AccountsClient.tsx',
 'app/(app)/billing/BillingView.tsx',
 'app/(app)/ca/audit/AuditView.tsx',
 'app/(app)/ca/billing/BillingView.tsx',
 'app/(app)/ca/documents/page.tsx',
 'app/(app)/ca/ledger/LedgerView.tsx',
 'app/(app)/ca/portal/page.tsx',
 'app/(app)/ca/reports/ReportsView.tsx',
 'app/(app)/ca/review/ReviewView.tsx',
 'app/(public)/privacy/CookiePolicy.tsx',
 'app/(app)/reports/ReportsView.tsx',
 'app/(app)/statements/StatementsView.tsx',
 'app/(app)/subscriptions/SubscriptionsView.tsx',
 'app/(app)/merchant-memory/MerchantMemoryTable.tsx',
 'app/(app)/transactions/TransactionTable.tsx',
];
for(const path of mobileTables){
 const source=read(path);
 assert.match(source,/mobile-card-table/,path+' must opt into mobile record cards');
 const unlabeled=[...source.matchAll(/<td(?![^>]*data-label)[^>]*>/g)];
 assert.equal(unlabeled.length,0,path+' has mobile table cells without data-label');
}

assert.match(read('app/(app)/ca/rules/RulesView.tsx'),/saved-rule-list/,'rules use responsive record lists instead of a wide table');
assert.match(read('app/components/WorkspaceDesk.module.css'),/\.libraryDesk\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/,'rule panels must stack below desktop widths');

const confirmFiles=[
 'app/(app)/merchant-memory/MerchantMemoryTable.tsx',
];
for(const path of confirmFiles)assert.doesNotMatch(read(path),/\bconfirm\(/,path+' must not use browser-native confirm()');

console.log('mobile + database audit contract OK');
