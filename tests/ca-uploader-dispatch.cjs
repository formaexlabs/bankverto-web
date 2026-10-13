const assert=require('node:assert/strict');
const fs=require('node:fs');

const filename='supabase/migrations/20261013160000_ca_uploader_processing_dispatch_parity.sql';
const sql=fs.readFileSync(filename,'utf8');
assert.match(sql,/create or replace function public\.prepare_processing_dispatch\(p_job_id uuid\)/i);
assert.match(sql,/security definer/i);
assert.match(sql,/auth\.uid\(\)/i);
assert.match(sql,/j\.id = p_job_id[\s\S]*j\.status in \('queued', 'failed', 'awaiting_input'\)/i);
assert.match(sql,/join public\.documents d[\s\S]*d\.id = v_document_id[\s\S]*d\.workspace_id = w\.id/i);
assert.match(sql,/w\.workspace_type = 'ca'/i);
assert.match(sql,/w\.deleted_at is null/i);
assert.match(sql,/d\.uploaded_by = v_user_id/i);
assert.match(sql,/wm\.user_id = v_user_id/i);
assert.match(sql,/raise exception 'processing_access_denied'/i);
assert.match(sql,/revoke all on function public\.prepare_processing_dispatch\(uuid\)[\s\S]*from public, anon/i);
assert.match(sql,/grant execute on function public\.prepare_processing_dispatch\(uuid\)[\s\S]*to authenticated, service_role/i);
assert.doesNotMatch(sql,/grant execute[\s\S]*to anon/i);
console.log('PASS CA own-document dispatch SQL role, job, workspace and uploader safeguards');
