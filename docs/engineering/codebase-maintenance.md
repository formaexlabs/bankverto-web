# Source ownership and service routing

[Repository guide](../../README.md) · [Deployment and migrations](../../database/README.md) · [Documentation](../README.md)

The Next.js application and background workers deploy from the same Vercel project. The browser uses Supabase Auth and uploads source files to private Supabase Storage. Server routes enforce workspace access, plan entitlements and quotas before creating work. Worker credentials are available only on the server.

| Flow | Entry point | Server and data boundary |
| --- | --- | --- |
| Browser, auth and workspace APIs | `proxy.ts`, `app/auth/`, `app/api/` | The proxy sets CSP and cache policy. Feature routes and Supabase enforce authentication, workspace access and permissions. |
| Statement upload and retry | `app/api/upload/`, `app/api/process/` | Supabase records the source and job. The dispatch route verifies access before publishing a scoped dispatch token. |
| Statement processing | `app/api/queues/process/`, `app/api/queues/process-priority/`, `lib/processing/` | Both queue lanes use the same worker. It validates the dispatch token, lease and source. It sends PDF, PNG and JPEG images to Cloudflare only after upload acknowledgment, and imports supported structured exports locally. |
| Native import and source rendering | `processing/native/`, `lib/processing/source-rendering.ts` | Next.js tracing in `next.config.ts` includes the parser and renderer assets needed by the deployed functions. |
| Exports | `app/api/export/`, `app/api/queues/export/`, `lib/exports/` | Synchronous routes use session-scoped queries. Background exports use a leased snapshot and store output in the private export bucket. Scheduled exports start through `/api/cron/exports` and the `export-schedules` consumer. |
| Retention | `app/api/cron/source-cleanup/` | The authenticated cron checks pending statements, expired exports and format-support files, then records cleanup in Supabase. |
| Billing | `app/api/billing/`, `lib/billing/` | Checkout and entitlements are server-controlled. The Razorpay callback verifies the raw request signature before an atomic, idempotent Supabase reconciliation. |
| Email | `app/auth/`, `lib/email/transactional-outbox.ts` | Supabase Auth handles confirmation and reset. Vercel drains the leased outbox to Resend for welcome and paid-plan notifications. |

## Deployment contracts

- `vercel.json` maps producers to queue callbacks and schedules the cron routes. The two `bankverto-ocr-standalone` topic names are existing Vercel delivery identifiers. Both consumers call the current statement worker. Keep these topics stable when moving source files.
- `lib/machine-routes.ts` lists exact paths that bypass interactive session handling in the proxy. Queue callbacks authenticate through Vercel, cron routes use `CRON_SECRET`, and the billing webhook verifies the Razorpay signature.
- New migrations live in `database/supabase/migrations/`. The top-level `supabase/migrations/` directory is frozen history used by regression tests. Use the [database guide](../../database/README.md) for deployable migrations and replay.
- Filesystem routes, deployment configuration and traced assets can be active even when no source file imports them. The UI uses the licensed WOFF2 assets. The Open Graph renderer uses the OTF variants.

Use [Cloudflare setup](../operations/cloudflare-setup.md), the [email rollout guide](../operations/lifecycle-mail-rollout.md), and the [repository guide](../../README.md) for operator settings. Dated release and audit records under [project records](../README.md#project-records) document earlier decisions.
