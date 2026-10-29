-- These tables intentionally expose no browser RLS policies. SECURITY DEFINER
-- RPCs enforce their own actor/lease checks; workers use service_role.
comment on table bankverto_internal.platform_admin_owner is 'Intentionally service-only. No anon/authenticated table policy; designated-owner checks use the guarded is_admin RPC.';
comment on table public.cloudflare_ai_capacity is 'Intentionally service-only. Provider capacity counters are accessed through service-only worker RPCs; clients cannot reserve or reset capacity.';
comment on table public.platform_security_events is 'Intentionally service-only. Security metadata is available only through the designated-owner summary RPC; no client table policies.';
comment on table public.retired_provider_permission_reviews is 'Intentionally service-only archival metadata. No client table access or RLS policies.';
comment on table public.statement_source_cleanup is 'Intentionally service-only. Source removal is processed by fenced server cleanup RPCs; clients cannot forge completion.';
comment on table public.transactional_emails is 'Intentionally service-only outbox. Workers use leased delivery RPCs; message content and delivery state are not exposed by client table policies.';
-- Retain unused indexes until representative production usage establishes redundancy.
create index if not exists transactional_emails_user_id_idx on public.transactional_emails(user_id);
