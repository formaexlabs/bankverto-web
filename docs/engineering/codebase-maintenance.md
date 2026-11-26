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

## Cleanup audit — 26 November 2026

The [private pre-cleanup archive](https://github.com/formaexlabs/bankverto-web/tree/archive/pre-compact-classifier-2026-11-26) preserves historical records, screenshots and old design documents removed in PR #295. The [database record archive](https://github.com/formaexlabs/bankverto-web/tree/c82ccf8cadb758f18591de95c8ce6fd649ad2b2f/database) preserves the four historical database audit/release documents and three obsolete evidence files; the living reconstruction guide and manifest-pinned hosted RLS prerequisite remain on main.

- `DESIGN.md` is the single active design guide. One historical pricing contract is retained because an active regression reads it.
- `database/supabase/migrations` is canonical. The frozen root migration tree is a reconstruction and regression input, not a second deployment target. Do not remove either.
- `CLAUDE.md` is an explicit shared-instructions pointer, not duplicated documentation.
- Retired API routes intentionally reply HTTP 410 via the shared response helper; retired pages redirect through the shared page helper. CA saved-rule previews and assistant replies have active callers.
- The vendored `xlrd` package is installed into Pyodide by `processing/native/parse.mjs` for .xls imports without a runtime pip download.
- Statement ISO minor units and the selectable currency list use one snapshot. Billing currency/provider data and historical statement currency recognition have separate purposes.
- Fiscal-year coverage and OCR checkpoint/page/running-balance completeness are distinct checks and have different callers.
- Python source semantics and the minimized legacy cue/category flow remain active for structural parsing and non-expanded processing scope. Expanded consent uses compact Gemma/GLM classification; do not send broader narrations or remove the narrower compatibility path to reduce file counts. The plain Node test/benchmark scripts directly execute the .mjs modules, so paired declarations are retained.
- The development verification scripts now live under `scripts/dev/`. An unused AppNav prop was removed; admin access still comes from the actual server authorization RPC.
- The offline Knip and Vulture runs cannot start because neither package is installed/cached. The earlier reference and AST sweep and TypeScript unused-local/parameter check are complementary checks, not proof that no unused export or dependency exists. Remove only verified unreachable code; never mechanically delete framework routes, traced native assets, or migrations.
