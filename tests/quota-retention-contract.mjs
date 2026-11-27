import fs from 'node:fs';
import assert from 'node:assert/strict';

const dashboard=fs.readFileSync('app/(app)/dashboard/page.tsx','utf8');
const durable=fs.readFileSync('supabase/migrations/20260927160000_durable_usage_and_access.sql','utf8');
const familyIsolation=fs.readFileSync('supabase/migrations/20261006060000_separate_personal_ca_upload_quotas.sql','utf8');

assert.match(dashboard,/Monthly uploads/,'dashboard must label quota as monthly');
assert.match(dashboard,/Resets \$\{resetLabel\}/,'dashboard must show the next monthly reset');
assert.match(dashboard,/at 05:30 IST/,'monthly UTC quota reset must be shown in local Indian time');
const billing=fs.readFileSync('app/(app)/billing/BillingView.tsx','utf8');
assert.match(billing,/Deleting a statement does not restore the monthly upload or page allowance/,'Billing must explain that deleting statements does not refund quotas');
assert.match(dashboard,/href='\/settings\?tab=billing'/,'usage details must be accessible from the dashboard');
assert.match(durable,/create table public\.document_usage/i,'durable usage ledger must exist');
assert.match(durable,/document_id uuid primary key/i,'usage ledger keeps document identity independently');
assert.doesNotMatch(durable,/document_id uuid[^;]*references public\.documents/i,'usage ledger must not cascade away when a document is deleted');
assert.match(durable,/select count\(\*\).*from public\.document_usage/is,'monthly upload usage must be counted from durable usage ledger');
assert.match(durable,/insert into public\.document_usage\(document_id,workspace_id,user_id,period_start\)/i,'new uploads must be charged to durable usage ledger');
assert.match(familyIsolation,/wu\.workspace_type='personal'/i,'Personal Free upload quota must be scoped to personal workspaces');
assert.match(familyIsolation,/wu\.workspace_type='ca'/i,'CA Free upload quota must be scoped to CA workspaces');
assert.doesNotMatch(familyIsolation,/bp\.code in \('personal_free','ca_free'\)/i,'free plan families must never share one upload counter');

console.log('monthly quota retention contract OK');

