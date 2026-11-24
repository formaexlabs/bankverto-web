<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/bankverto-logo-reversed.svg">
  <img src="public/bankverto-logo.svg" alt="Bankverto" width="220">
</picture>

# Bankverto Web

Bankverto helps people and accounting teams turn bank statements into organized, reviewable records. This repository contains the Next.js application for Personal Finance and the CA Workspace, along with its API routes, data contracts, and release tooling.

[Bankverto](https://bankverto.com) · [Documentation](docs/README.md)

## Repository map

| Area | Location |
| --- | --- |
| Pages, components, styles, and fonts | [app](app/) |
| HTTP endpoints, queue consumers, and scheduled tasks | [app/api](app/api/) |
| Business rules and provider adapters | [lib](lib/) |
| Statement workers and native format parser | [lib/processing](lib/processing/), [processing/native](processing/native/) |
| Export request, formatting, and worker code | [lib/exports](lib/exports/) |
| Supabase schema and deployment migrations | [database](database/) |
| Auth templates and frozen migration history | [supabase](supabase/) |
| Brand marks and public assets | [public](public/) |
| Regression tests and data fixtures | [tests](tests/) |
| Build and maintenance commands | [scripts](scripts/), [config](config/), [tools](tools/), [.github/workflows](.github/workflows/) |
| Product and interface guidance | [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md) |

See the [source ownership guide](docs/engineering/codebase-maintenance.md) for service boundaries and paths that matter to deployment or compatibility.

## Environment configuration

Copy [`.env.example`](.env.example) to `.env.local` and use a separate development Supabase project. Production values are configured on Vercel.

| Integration | Variables |
| --- | --- |
| App and Supabase Auth | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Workers and scheduled jobs | `SUPABASE_SERVICE_ROLE_KEY`, `BANKVERTO_PROCESSING_INPUT_KEY` (64 hex characters), `CRON_SECRET` (at least 16 characters) |
| Statement vision and descriptions | `BANKVERTO_VISION_CLOUDFLARE_ACCOUNT_ID`, `BANKVERTO_VISION_CLOUDFLARE_API_TOKEN`, optional `BANKVERTO_VISION_TIMEOUT_MS`, `BANKVERTO_DESCRIPTION_CLOUDFLARE_ACCOUNT_ID`, `BANKVERTO_DESCRIPTION_CLOUDFLARE_API_TOKEN` |
| Transactional email | `RESEND_API_KEY` |
| Live billing | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `BANKVERTO_LIVE_CHECKOUT_ENABLED` |

The template lists optional catalog, Razorpay subscription-cycle, and supplier disclosure settings. Keep provider secrets and the Supabase service-role key server-side.

## Shared database ownership

New schema changes belong to `database/supabase/migrations`. Use the Supabase CLI
with `--workdir database`; top-level `supabase/migrations` is frozen history.
See [migration recovery and deployment instructions](database/README.md). Run
`npm run test:migrations` before submitting schema changes.

## Production deployment

Deploy this repository to the `bankverto-web` Next.js project on Vercel. The canonical site is `https://bankverto.com`. Apply applicable migrations before deploying application code that depends on them.

Vercel Queues dispatch statement processing and export generation. The statement worker renders acknowledged PDFs and images for Cloudflare Gemma vision and reads supported structured bank exports locally. Supabase manages authentication, durable job state, and private storage. See [source ownership and service routing](docs/engineering/codebase-maintenance.md) for paths, permissions, and release contracts.

Supabase Auth SMTP handles confirmation and password reset. The Vercel outbox worker sends welcome and paid-plan email through Resend using database leases and provider idempotency keys. See [transactional email rollout](docs/operations/lifecycle-mail-rollout.md).

## Local checks

```bash
npm ci
npm run lint
npm run typecheck
npm run test:migrations
npm run build
```

Use `npm run test:statement-workers`, `npm run test:exports`,
`npm run test:billing`, and `npm run test:transactional-mail` for focused checks.

## Source-file retention

Originals are temporary recovery inputs. After successful financial persistence, the worker removes the original
and OCR/AI checkpoints; extracted records remain available. Source downloads and
previews return 410 after success, and the UI directs users to their own copy.
Storage outages leave a durable deletion task and trigger queue retries. The
authenticated `/api/cron/source-cleanup` daily sweep also retries cleanup and
expired unreferenced uploads. The worker handles primary deletion.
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

Statement vision and transaction descriptions use Cloudflare Workers AI. Configure the model account IDs and restricted API tokens on Vercel. See [Cloudflare setup](docs/operations/cloudflare-setup.md).

The cutover migration retires the prior precautionary provider-permission hold without marking that record approved. Its private history is retained. Upload preparation requires acknowledgment of the current document-processing notice, workspace access, and available quota. The processing readiness check validates worker configuration.

The paid-launch supplier, hosting and security arrangements remain separate and unconfirmed.
