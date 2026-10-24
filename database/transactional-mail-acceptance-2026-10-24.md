# Transactional email acceptance — 24 October 2026

## Database replay and security

The pinned reconstruction recipe completed in a disposable Vercel Sandbox running Docker and PostgreSQL 17 (Supabase CLI 2.121.0). All 187 local migrations applied: 180 canonical files, including the email outbox, plus seven local-only supplements. The reset log ended with `Finished supabase db reset.`

The outbox had RLS enabled; anonymous and authenticated roles lacked table access and could not execute claim/completion RPCs. The service role could execute them. Auth and subscription triggers were present. The 58 existing authenticated-callable SECURITY DEFINER functions matched production after whitespace normalization (definition fingerprint `11cc1a7fb578da415f2e4a0977984203`); effective anon/authenticated/service-role execute permissions also matched (fingerprint `6263172050e193d69a3db5af1bf1d17d`). This verifies those functions, not complete database equivalence or a comprehensive authorization audit.

The standalone rollback-only test in `tests/db/transactional-mail-full-schema.sql` passed against that full schema. It exercised signup with synthetic consent metadata, first email confirmation, repeated confirmation, checkout reservation, paid activation, repeated activation, claims, wrong-lease rejection, completion, payload redaction and client privilege denial. Fixtures were rolled back; no actual email was sent.

Focused PGlite queue tests and all five Python mail-rendering/provider-isolation tests passed. Earlier matching web and container preview builds passed their full suites. The migration filename and fixture reference were then reconciled to the authoritative production migration version, without changing its SQL.

## Production schema

Compared all 179 applied production versions with the canonical directory: only the new outbox was pending, with no missing historical versions. Applied only that reviewed SQL through the Supabase migration API; the API assigned version `20261024210656`, now reflected in the canonical filename. No migration-history repair or historical replay was used. Post-apply checks found zero queued messages, RLS enabled, no client read privileges, and service-only claim/completion execution. No historical customer mail was backfilled.

## Remaining delivery gate

SMTP signup confirmation and reset emails remain configured. Welcome/subscription provider delivery still requires a sending-only Resend key restricted to bankverto.com, configuration in the processing production environment, and live receipt verification. Passing synthetic fixtures does not establish inbox delivery or a new real-money checkout. The existing 58 privileged-function advisory findings and leaked-password screening limitation remain separately tracked.
