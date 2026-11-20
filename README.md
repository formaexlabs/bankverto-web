<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/bankverto-logo-reversed.svg">
  <img src="public/bankverto-logo.svg" alt="Bankverto" width="220">
</picture>

# Bankverto Web

Bankverto helps people and accounting teams turn bank statements into organized, reviewable records. This repository contains the Next.js application for Personal Finance and the CA Workspace, along with its API routes, data contracts, and release tooling.

[Bankverto](https://bankverto.com) · [Documentation](docs/README.md) · [Complete file index](docs/engineering/file-index.md)

## Repository map

| Area | Location |
| --- | --- |
| Pages, components, styles, and fonts | [app](app/) |
| HTTP endpoints and workers' entry points | [app/api](app/api/) |
| Business rules and server integrations | [lib](lib/) |
| Supabase schema and deployment migrations | [database](database/) |
| Auth templates and frozen migration history | [supabase](supabase/) |
| Brand marks and public assets | [public](public/) |
| Regression tests and data fixtures | [tests](tests/) |
| Build and maintenance commands | [scripts](scripts/), [config](config/), [tools](tools/), [.github/workflows](.github/workflows/) |
| Product and interface guidance | [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md) |

See the [source ownership guide](docs/engineering/codebase-maintenance.md) for service boundaries and paths that matter to deployment or compatibility.

## Environment variables

Supabase and processing settings are required for normal operation. Razorpay
settings are required only when enabling paid checkout and webhooks.

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `BANKVERTO_SERVICES_URL` (private Modal service gateway URL)
- `BANKVERTO_SERVICES_MODAL_KEY`
- `BANKVERTO_SERVICES_MODAL_SECRET`
- `BANKVERTO_SERVICES_SHARED_SECRET`
- `CRON_SECRET` (at least 16 characters; authenticates export and source-cleanup sweeps)
- `NEXT_PUBLIC_APP_URL`
- `RAZORPAY_KEY_ID` (required only to activate live payments)
- `RAZORPAY_KEY_SECRET` (required only for live payments; server-only)
- `RAZORPAY_WEBHOOK_SECRET` (required only for live webhooks; server-only)
- `RAZORPAY_MONTHLY_TOTAL_COUNT` (optional override; default 120 monthly cycles / 10 years)
- `RAZORPAY_YEARLY_TOTAL_COUNT` (optional override; default 10 yearly cycles / 10 years)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, for the Vercel email and webhook runtimes)
- `RESEND_API_KEY` (server-only, for Vercel transactional email)
- `BANKVERTO_TRANSACTIONAL_MAIL_RUNTIME=vercel` (opt into Vercel outbox delivery)
- `BANKVERTO_BILLING_WEBHOOK_RUNTIME=vercel` (opt into direct Vercel webhook reconciliation)

The Modal gateway credentials, Razorpay secrets, and subscription-cycle settings are server-side values. Never prefix secrets with `NEXT_PUBLIC_`.

Razorpay requires an explicit total billing-cycle count when a subscription is created and supports subscriptions for a maximum of 10 years. Bankverto therefore defaults to the maximum supported horizon (120 monthly cycles or 10 yearly cycles). The two total-count environment variables are optional overrides for a shorter commercial term.

## Shared database ownership

New schema changes belong to `database/supabase/migrations`. Use the Supabase CLI
with `--workdir database`; top-level `supabase/migrations` is frozen history.
See [migration recovery and deployment instructions](database/README.md). Run
`npm run test:migrations` before submitting schema changes.

## Production deployment

Deploy this repository as a Next.js project. Configure the Supabase public URL/key and the server-only Modal gateway variables in the deployment environment.

Statement dispatch and checkout still use the existing private Modal gateway. `BANKVERTO_SERVICES_SHARED_SECRET` on Vercel must match the deployed gateway's bearer credential.

Do not commit `.env` files or service-role keys.

### Vercel transactional email and billing webhooks

Set the two runtime switches only on a deployment configured with the matching
Supabase service key. Email also needs a Resend sending key for the verified
Bankverto sender. The webhook URL and signing secret stay the same. Its handler
continues to verify the original request before applying the event to the same
atomic database procedure. Email continues to use the same leased outbox,
message templates and delivery idempotency keys. These switches are independent
of checkout/catalog, statement processing and source cleanup. See the
[transactional email rollout](docs/operations/lifecycle-mail-rollout.md) for delivery verification.

## Local checks

```bash
npm ci
npm run typecheck
npm run build
```

Additional offline checks: `npm run test:db`, `npm run test:source-retention`,
and `node --test --test-concurrency=4 tests/*.cjs tests/*.mjs`.

## Source-file retention

Apply the source-cleanup and source-deletion-policy migrations before deploying
the matching processing release and frontend. Originals are temporary recovery
inputs. After successful financial persistence, the worker removes the original
and OCR/AI checkpoints; extracted records remain available. Source downloads and
previews return 410 after success, and the UI directs users to their own copy.
Storage outages leave a durable deletion task and trigger queue retries. The
authenticated `/api/cron/source-cleanup` daily sweep also retries cleanup and
expired unreferenced uploads. It is a backstop, not the primary deletion path.
Provider backups and internal provider retention are separate from application
object deletion and are not represented as instantly erased.


## Razorpay production activation

1. Generate **Live mode** Razorpay API keys and configure the server-only environment variables above in the production deployment.
2. Configure the live webhook URL as `https://bankverto.com/api/billing/webhook` with the same secret stored in `RAZORPAY_WEBHOOK_SECRET`.
3. Subscribe the webhook to: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.paused`, `subscription.resumed`, `subscription.cancelled`, `subscription.completed`, and `subscription.expired`.
4. Keep Razorpay payment capture configured for automatic capture; Bankverto grants PAYG credits only after a captured/paid provider event.
5. As a Bankverto admin, POST `/api/billing/sync-plans`. The route creates or recovers the 10 tagged Razorpay plans, revalidates any existing provider IDs, and atomically activates the paid catalog + PAYG packs only when all ten plans are valid.

Do not activate paid plans manually in the database before plan synchronization succeeds.

## Cloudflare Workers AI

Statement enrichment and opt-in AI Assistant answers use Cloudflare Workers AI, with no retired-provider fallback. Configure the account ID and restricted API token only on the processing project; the web project keeps its existing processing URL/shared secret. See [Cloudflare setup](docs/operations/cloudflare-setup.md).

The cutover migration retires the prior precautionary provider-permission hold without marking that record approved. Its private history is retained. Upload preparation still requires the current explicit document-processing notice, workspace access and available quota. Availability is checked against the processing service health/configuration, not an invented provider approval. This technical check does not certify legal compliance.

The paid-launch supplier, hosting and security arrangements remain separate and unconfirmed.
