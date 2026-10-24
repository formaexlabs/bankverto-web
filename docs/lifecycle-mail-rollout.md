# Transactional email rollout

Web PR175 and processing PR126 are prepared and tested. The existing Supabase SMTP confirmation/reset templates remain live. Welcome/subscription mail is not live yet.

1. Run the full canonical database reconstruction procedure in database/README.md on a Docker-capable host and include 20261024200028_branded_transactional_notifications.sql. The focused PGlite outbox test passed, but it is not the full historical reconstruction.
2. Check migration history and dry-run with the canonical workdir; apply only the new outbox migration to the intended production project.
3. Merge and deploy the matching processing and web changes. Both preview builds passed their full existing suites; the backend remains fail-closed without RESEND_API_KEY.
4. After action-time approval, create a sending-only API key restricted to bankverto.com and configure RESEND_API_KEY in the processing project production environment. Never put it in NEXT_PUBLIC variables or Git. Redeploy the backend.
5. Verify first-confirmation welcome mail and paid-plan activation with synthetic fixtures before sending customer mail. Confirmation/reset messages continue through Supabase SMTP.

No historical mail is backfilled. A welcome is queued after email confirmation, and a plan notification only when a paid subscription becomes active. Leased claims and provider idempotency prevent duplicate sends; sent rows redact recipient/plan payload. Provider errors never fail the auth or billing response.

Retry dispatch occurs after verified auth callbacks, successfully applied billing webhooks and the existing authenticated daily cleanup cron. A delivery that has exhausted five attempts or is older than 23 hours is held for manual provider-receipt review; do not reset its deduplication key blindly.
