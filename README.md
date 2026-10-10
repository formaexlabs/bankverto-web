# Bankverto Web

Production Next.js frontend for Bankverto.

## Required environment variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `PROCESSING_API_URL`
- `PROCESSING_SHARED_SECRET`
- `NEXT_PUBLIC_APP_URL`
- `RAZORPAY_KEY_ID` (Live mode key ID)
- `RAZORPAY_KEY_SECRET` (Live mode secret; server-only)
- `RAZORPAY_WEBHOOK_SECRET` (Live webhook signing secret; server-only)
- `RAZORPAY_MONTHLY_TOTAL_COUNT` (optional override; default 120 monthly cycles / 10 years)
- `RAZORPAY_YEARLY_TOTAL_COUNT` (optional override; default 10 yearly cycles / 10 years)

The processing API URL, shared secret, Razorpay secrets, and subscription-cycle settings are server-side values. Never prefix secrets with `NEXT_PUBLIC_`.

Razorpay requires an explicit total billing-cycle count when a subscription is created and supports subscriptions for a maximum of 10 years. Bankverto therefore defaults to the maximum supported horizon (120 monthly cycles or 10 yearly cycles). The two total-count environment variables are optional overrides for a shorter commercial term.

## Production deployment

Deploy this repository as a Next.js project. Configure the Supabase public URL/key and the server-only processing variables in the deployment environment.

The processing repository must be deployed separately as a private FastAPI service. Its `PROCESSING_SHARED_SECRET` must exactly match the web deployment's value.

Do not commit `.env` files or service-role keys.

## Local checks

```bash
npm install
npm run typecheck
npm run build
```


## Razorpay production activation

1. Generate **Live mode** Razorpay API keys and configure the server-only environment variables above in the production deployment.
2. Configure the live webhook URL as `https://bankverto.vercel.app/api/billing/webhook` with the same secret stored in `RAZORPAY_WEBHOOK_SECRET`.
3. Subscribe the webhook to: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.paused`, `subscription.resumed`, `subscription.cancelled`, `subscription.completed`, and `subscription.expired`.
4. Keep Razorpay payment capture configured for automatic capture; Bankverto grants PAYG credits only after a captured/paid provider event.
5. As a Bankverto admin, POST `/api/billing/sync-plans`. The route creates or recovers the 10 tagged Razorpay plans, revalidates any existing provider IDs, and atomically activates the paid catalog + PAYG packs only when all ten plans are valid.

Do not activate paid plans manually in the database before plan synchronization succeeds.

## Financial-data processing permission

The legal audit in [docs/legal-audit-2026-10-10.md](docs/legal-audit-2026-10-10.md) introduces a fail-closed permission record. Migration `20261010111500_legal_evidence_boundaries.sql` defaults it to unconfirmed. New uploads, retries and dispatch-token validation are paused; calculated assistant summaries, review, export, deletion and subscription cancellation remain available.

A provider key, trial credit, user's checkbox or open-source model licence is not permission to process personal financial information in production. Confirm the actual NVIDIA production/data terms and transfer safeguards first. Keep the evidence private. An authorised operator can then update the singleton `financial_processing_permissions` row through the trusted service/administrative database path, recording `approved`, `confirmed_at` and a non-secret internal `evidence_reference`. Ordinary accounts cannot read the evidence or change this record. Do not approve it merely to restore functionality. Revocation immediately prevents new dispatch and validation of previously issued tokens.

`GET /api/processing-readiness` publishes only the resulting availability boolean, and treats database errors as unavailable. Money Assistant requires a fresh explicit AI choice with the current notice version; summaries are calculated within Bankverto by default. Paid checkout retains its separate supplier, hosting, AI and security readiness requirements.
