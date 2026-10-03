import fs from 'node:fs';
import assert from 'node:assert/strict';

const route=fs.readFileSync('app/api/documents/[id]/route.ts','utf8');
const migration=fs.readFileSync('supabase/migrations/20261001034500_fix_statement_delete_storage_policy.sql','utf8');
const auditPolicy=fs.readFileSync('supabase/migrations/20261002191704_allow_scoped_audit_insert.sql','utf8');
const audit=fs.readFileSync('lib/audit.ts','utf8');

assert.match(route,/alreadyDeleted:true/,'repeat or already-complete deletes must be idempotent');
assert.match(route,/void recordAudit\(supabase/,'audit logging must be fire-and-forget after successful deletion');
assert.match(audit,/try\{[\s\S]*client\.auth\.getUser\(\)[\s\S]*client\.from\('audit_logs'\)\.insert/,'audit helper must isolate scoped session logging failures');
assert.doesNotMatch(audit,/createAdminClient\(\)/,'audit helper must not require service-role configuration');
assert.match(auditPolicy,/actor_id\s*=\s*\(select auth\.uid\(\)\)/i,'audit insert policy must bind actor identity to the authenticated user');
assert.match(auditPolicy,/is_ca_workspace_manager\(workspace_id\)/i,'audit insert policy must keep CA writes workspace-scoped');
assert.match(audit,/workspace_audit_unavailable/,'audit helper must catch unexpected failures');
assert.doesNotMatch(audit,/record_workspace_audit/,'delete audit must not depend on a client-callable generic RPC');
assert.match(route,/sourceObjectStillExists/,'storage removal must be verified before deleting the database row');
assert.doesNotMatch(route,/await createAdminClient\(\)\.from\("audit_logs"\)/,'audit must not be able to throw through the DELETE response');
assert.match(migration,/d\.storage_path\s*=\s*storage\.objects\.name/i,'storage delete policy must authorize the actual object path');
assert.doesNotMatch(migration,/d\.storage_path\s*=\s*w\.name/i,'storage delete policy must not compare a file path to workspace name');

console.log('statement delete contract OK');
