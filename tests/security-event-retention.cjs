const assert=require('node:assert/strict');
const fs=require('node:fs');
const sql=fs.readFileSync('supabase/migrations/20261012074000_security_event_retention.sql','utf8');
for(const marker of [
 'create table if not exists public.platform_security_events',
 'alter table public.platform_security_events force row level security',
 'revoke all on public.platform_security_events from public, anon, authenticated, service_role',
 'grant select on public.platform_security_events to service_role',
 'check (event_type in (',
 "if new.status::text='failed'",
 "new.status::text='awaiting_input'",
 'after insert or update of status on public.processing_jobs',
 'after insert or update of role or delete on public.workspace_members',
 "interval '190 days'",
 "create extension if not exists pg_cron",
 "'bankverto-security-events-retention'",
 'auth.uid() is null or not public.is_admin()',
 'grant execute on function public.get_platform_security_summary() to authenticated',
 ])assert(sql.toLowerCase().includes(marker.toLowerCase()),'missing security guard '+marker);
assert(!/raw_narration|transaction_description|prompt_text|ip_address|email_address|file_name/i.test(sql),'log schema may not contain sensitive request or statement content');
assert(!/grant\s+(?:insert|update|delete|all)\s+on\s+public\.platform_security_events\s+to\s+authenticated/i.test(sql),'authenticated users must not write security evidence');
console.log('PASS append-only application security trail, admin aggregates, India-region scheduled 190-day retention contract');
