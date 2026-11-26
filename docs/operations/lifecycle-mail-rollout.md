# Transactional email rollout

The complete database replay and full-schema trigger/permission test passed on 24 October 2026. The outbox is applied to production as `20261024210656_branded_transactional_notifications.sql`; no historical email was backfilled. Evidence and limits are in [transactional-mail-acceptance-2026-10-24.md](https://github.com/formaexlabs/bankverto-web/blob/c82ccf8cadb758f18591de95c8ce6fd649ad2b2f/database/transactional-mail-acceptance-2026-10-24.md).

Confirmation and reset messages use Supabase Auth SMTP. Welcome and paid-plan messages use the transactional outbox.

1. Configure the Production `SUPABASE_SERVICE_ROLE_KEY` for the same Supabase project as `NEXT_PUBLIC_SUPABASE_URL`, and a sending-only `RESEND_API_KEY` for Bankverto. Both are server-only.
2. Deploy the web release containing the direct outbox sender.
3. Verify delivery using an operator-controlled fixture account and confirm that its outbox entry is marked sent. Keep customer subscriptions out of the test.

The Vercel sender uses the existing database lease and provider idempotency key for pending deliveries.

A welcome is queued only after email confirmation. A plan notification is queued only on paid activation. Leased claims and provider idempotency prevent duplicate sends; sent rows redact recipient/plan payload. Provider errors do not fail auth or billing responses.

Retry dispatch follows verified auth callbacks, applied billing webhooks and the authenticated daily cleanup cron. A delivery with five attempts or older than 23 hours is held for provider-receipt review; never reset its deduplication key blindly.
