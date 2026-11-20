# Transactional email rollout

The complete database replay and full-schema trigger/permission test passed on 24 October 2026. The outbox is applied to production as `20261024210656_branded_transactional_notifications.sql`; no historical email was backfilled. Evidence and limits are in [transactional-mail-acceptance-2026-10-24.md](../../database/transactional-mail-acceptance-2026-10-24.md).

Confirmation and reset messages use Supabase Auth SMTP. Welcome and paid-plan messages use the transactional outbox.

1. Configure the Production `SUPABASE_SERVICE_ROLE_KEY` for the same Supabase project as `NEXT_PUBLIC_SUPABASE_URL`, and a sending-only `RESEND_API_KEY` for Bankverto. Both are server-only.
2. Deploy the web release containing the direct outbox sender with `BANKVERTO_TRANSACTIONAL_MAIL_RUNTIME=vercel`.
3. Verify delivery using an operator-controlled fixture account and confirm that its outbox entry is marked sent. Keep customer subscriptions out of the test.

When the runtime switch is unset, the existing private delivery bridge handles the outbox. Each sender uses the same database lease and provider idempotency key.

A welcome is queued only after email confirmation. A plan notification is queued only on paid activation. Leased claims and provider idempotency prevent duplicate sends; sent rows redact recipient/plan payload. Provider errors do not fail auth or billing responses.

Retry dispatch follows verified auth callbacks, applied billing webhooks and the authenticated daily cleanup cron. A delivery with five attempts or older than 23 hours is held for provider-receipt review; never reset its deduplication key blindly.
