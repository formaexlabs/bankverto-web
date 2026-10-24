# Transactional email rollout

The complete database replay and full-schema trigger/permission test passed on 24 October 2026. The outbox is applied to production as `20261024210656_branded_transactional_notifications.sql`; no historical email was backfilled. Evidence and limits are in [transactional-mail-acceptance-2026-10-24.md](../database/transactional-mail-acceptance-2026-10-24.md).

Web PR175 and processing PR126 contain the matching dispatch and delivery changes. Confirmation/reset SMTP remains live. Welcome/subscription delivery requires a production sending key and live verification.

1. Merge and deploy processing PR126 and web PR175. The backend remains fail-closed without `RESEND_API_KEY`.
2. After action-time approval, create a sending-only key restricted to bankverto.com; configure `RESEND_API_KEY` only in the processing production environment, then redeploy. Never place it in `NEXT_PUBLIC` variables, Git or logs.
3. Verify delivery using an operator-controlled fixture account; do not change a customer's real subscription for testing.

A welcome is queued only after email confirmation. A plan notification is queued only on paid activation. Leased claims and provider idempotency prevent duplicate sends; sent rows redact recipient/plan payload. Provider errors do not fail auth or billing responses.

Retry dispatch follows verified auth callbacks, applied billing webhooks and the authenticated daily cleanup cron. A delivery with five attempts or older than 23 hours is held for provider-receipt review; never reset its deduplication key blindly.
