import fs from 'node:fs';
import assert from 'node:assert/strict';

const route=fs.readFileSync('lib/delete-statement.ts','utf8');
const migration=fs.readFileSync('supabase/migrations/20261001034500_fix_statement_delete_storage_policy.sql','utf8');
const auditPolicy=fs.readFileSync('supabase/migrations/20261002191704_allow_scoped_audit_insert.sql','utf8');
const audit=fs.readFileSync('lib/audit.ts','utf8');

assert.match(route,/alreadyDeleted:true/,'repeat or already-complete deletes must be idempotent');
assert.match(route,/await recordAudit\(s/,'audit logging must follow successful deletion');
assert.match(audit,/try\{[\s\S]*client\.auth\.getUser\(\)[\s\S]*client\.from\('audit_logs'\)\.insert/,'audit helper must isolate scoped session logging failures');
assert.doesNotMatch(audit,/createAdminClient\(\)/,'audit helper must not require service-role configuration');
assert.match(auditPolicy,/actor_id\s*=\s*\(select auth\.uid\(\)\)/i,'audit insert policy must bind actor identity to the authenticated user');
assert.match(auditPolicy,/is_ca_workspace_manager\(workspace_id\)/i,'audit insert policy must keep CA writes workspace-scoped');
assert.match(audit,/workspace_audit_unavailable/,'audit helper must catch unexpected failures');
assert.doesNotMatch(audit,/record_workspace_audit/,'delete audit must not depend on a client-callable generic RPC');
assert.match(route,/storage_delete_verification_failed/,'storage removal must be verified before deleting the database row');
assert.doesNotMatch(route,/await createAdminClient\(\)\.from\("audit_logs"\)/,'audit must not be able to throw through the DELETE response');
assert.match(migration,/d\.storage_path\s*=\s*storage\.objects\.name/i,'storage delete policy must authorize the actual object path');
assert.doesNotMatch(migration,/d\.storage_path\s*=\s*w\.name/i,'storage delete policy must not compare a file path to workspace name');

const confirmation=fs.readFileSync('app/components/ConfirmAction.tsx','utf8');
assert.match(confirmation,/if\(result!==false\)setOpen\(false\)/,'failed deletion must keep the dialog open');
assert.match(confirmation,/createPortal\([\s\S]*document.body/,'table overflow must not clip the confirmation');
assert.match(confirmation,/confirm-error.*role="alert"/,'deletion errors must be announced inside the dialog');
console.log('statement delete contract OK');

