# Remaining release acceptance — 28 October 2026

Historical preparation notes follow. See `production-release-2026-10-29.md` for
the current release execution and explicitly waived CI gate. Processing PR #128 depends on the web-owned diagnostics and
provider-backoff, support-copy and partial-draft migrations. Never merge/deploy the worker ahead of that schema.

## Web changes

Security headers have one static owner (`next.config.ts`); CSP is generated once
per request in `proxy.ts` and forwarded to Next with an unpredictable nonce.
Root rendering is dynamic and HTML responses are private/no-store so a CDN cannot
replay nonces. Supabase HTTPS/WSS and Razorpay checkout/frames are scoped explicitly.
Production scripts have no unsafe-inline or unsafe-eval. Style attributes remain
allowed for existing React layout and the checkout overlay. JSON-LD receives the
same nonce. Dynamic rendering changes public-page caching and should be monitored.

Client loaders update state from completed requests; user actions start refresh
state. Request/selection changes reset scoped state before rendering it. CA
navigation cannot display a previously selected workspace's resolved access while
new membership is loading. Private source images use unoptimized Next Image.
Internal navigation uses the app router. The stale deployment revision file is
removed; Vercel Git commit metadata is authoritative. Public production database
identity is shared by scripts/tests/CI through `config/production.mjs`.

Specific extraction codes now have one-line recovery hints. Row evidence shows
date-order/endpoint review reasons and bounded financial-fault class labels.
Existing counterparty/category inline edits retain the guarded review RPC and audit
trail. Exact display-only balance deltas highlight consecutive known-currency source rows.
Ambiguous chronology, filtered gaps and already-lossy numeric values abstain.
Canonical financial edits remain restricted. The new support-copy path requires
separate explicit consent and private storage; it does not alter canonical values.

## Database and operations observations

The additive migrations are proposed only: bounded anonymous format fields;
lease-checked deferred provider backoff; six intentional service-only table
comments plus the missing transactional email user foreign-key index; and the
private support-copy consent/cleanup migration. The
`enqueue-processing` deployed Edge Function source is recovered without redeploying
it. Follow `database/README.md` for linked migration inventory/dry run and disposable
PostgreSQL replay. PGlite regressions do not replace full PostgreSQL replay.

Advisors were re-read on 28 October: security has 58 authenticated-definer warnings,
6 intentional no-policy tables and leaked-password protection disabled; performance
has 1 uncovered foreign key and 15 unused indexes. Counts are findings, not grouped
lint rows. No production DDL has run, so these counts are not claimed reduced.
The 58 functions are classified individually in the security review document.
Unused indexes were retained pending representative usage.

Chrome confirms Confirm Email ON and custom SMTP ON with Resend. No settings were
changed. Delivery, confirmation-link and password-reset mailbox checks still need
operator participation. Leaked-password protection is unavailable on the current
Free plan; the UI explicitly requires Pro or above. No paid upgrade was purchased.

Production CRON_SECRET was rotated and changed to Sensitive without reading or
printing its prior value. It takes effect on the next production deployment.
Cloudflare variable comments no longer say Setup pending. Seventeen preview-only
variables remain attached to old test branches; previews/deployments were retained.
The connector has no environment deletion action. Production preview sharing and
future previews were disabled in the preceding pass. Do not claim the remaining
preview secrets were removed or existing deployment snapshots scrubbed.

Cloudflare dashboard requires sign-in. Minimal Workers AI token scope, account
match, DNS and WAF rules remain unverified; the login tab is retained for handoff.
The real 3036 quota pause must be observed without deliberately exhausting paid
capacity. Existing readiness tests reject payment when supplier/launch declarations
are incomplete; test runs create no actual payment or provider objects.

## Release gates and product decisions

- Complete broader financial-review/salvage acceptance before calling the entire
  original mission complete. The first private CSV date-completion salvage path
  is implemented; PDF/scanned salvage and arbitrary missing financial rows remain
  unsupported. Partial salvage stays OFF and requires explicit enablement approval.
- Early certified export before mandatory enrichment remains unimplemented. See
  the processing design note; explicit product approval is required.
- Provision consented de-identified real statements; synthetic inventory labels
  do not certify actual banks, scan variants or regional/CJK layouts.
- Restore GitHub runner billing, run container verification and complete disposable
  PostgreSQL replay. No test database was recreated and no production financial
  fixtures were inserted. A CSV end-to-end smoke against a disposable test database
  still needs that environment.
- Apply canonical pending migrations in order, release the web queue change and
  then the worker, and verify health plus signed-in checkout/processing in a real
  browser. Keep live payment gated until all supplier facts are confirmed.

Rollback: redeploy the prior app revisions. Additive columns/indexes may remain
unused; preserve all applied migration history and financial records. A rollback
deployment uses current environment configuration, including the rotated cron secret.


## 29 October continuation

The explicit format-support action is implemented for failed statements. It starts
with an unchecked, separate support-only notice; no file or token is sent before
submission. It accepts the existing statement extensions up to 25 MB, enforces
current document ownership/CA scope inside the RPC, and limits outstanding copies.
Completion checks the actual storage object and creates an idempotent support
receipt. A lost transfer/finish response can recover without another upload.

The private bucket has no public access. Withdrawal and 14-day expiry revoke new
reads; scheduled cleanup removes copies after any previously minted two-hour upload
capabilities expire (with a five-minute margin). A parent user/document deletion
keeps the cleanup receipt and withdraws access, preventing orphaned objects. Cleanup
verifies storage absence and scrubs filename/hash/path metadata. Withdrawal does not
refund a pending-copy slot before cleanup, so pending signed tokens cannot bypass
capacity limits. This permission never constitutes corpus or training consent.
The support receipt remains subject to the existing support/account retention flow.

Three new authenticated RPCs (`prepare_format_support_upload`,
`finish_format_support_upload`, `withdraw_format_support_upload`) are intentionally
user-facing with explicit current-user checks. Two cleanup RPCs and the orphan
withdrawal trigger are not client-callable. The separate database regression covers
consent, RLS/cross-user rejection, completion, expiry, withdrawal, capacity, and
cleanup safety. This new migration must precede the updated worker cleanup endpoint.

The nonce policy explicitly includes the same project's dedicated
`*.storage.supabase.co` origin used by resumable uploads; it does not allow other
Supabase projects. This was caught before deployment. The clean production build
uses Node 22, matching CI. Current runtime acceptance does not replace a real
signed-in browser upload/checkout and disposable PostgreSQL replay.


Validation checkpoint: Node 22 passed the original 23 `test:*` scripts plus the new rendered-CSP runtime script, the complete prebuild
battery, TypeScript, ESLint with zero warnings, and a production build. Five local
production HTTP responses (login, home twice, pricing, guide) had fresh response
nonces matching every script/JSON-LD tag, a single policy header, the explicit
project storage origin, HSTS and private/no-store caching. These checks do not
constitute a signed-in live Razorpay transaction or consent to make one.

Existing production storage policies were read on 29 October: all eight are scoped
to bank-statements or exports; none grants generic access to the new support bucket.
The support tests also prove no unprepared insert, no client overwrite/delete, and
no receipt/finish access after workspace authority is revoked.

The local reconstruction helper now places its checksum-pinned catalog repair
after the recovered baseline and before forward migrations, using only a renamed
unlinked temporary supplement. Canonical/applied filenames and SQL are unchanged.
The migration suite checks this ordering; full PostgreSQL replay remains a gate.

The rendered-CSP HTTP check is now repeatable with `npm run test:csp-runtime`
after a production build and runs in CI after the build. It also rejects a
client-supplied nonce and policy before checking the rendered output.

## Private partial-date drafts

The fifth additive migration, `20261029051318_partial_date_completion_drafts.sql`,
adds lease-fenced private drafts and an immutable date audit trail. The worker flag
`BANKVERTO_PARTIAL_SALVAGE` remains unset/OFF; enablement requires Dakshil's sign-off.
CSV-only eligibility requires at least 95% fully parsed rows and 100% exact money,
explicit directions, known currency and an unbroken balance chain across all rows.
No placeholder dates or inferred amounts enter transactions. The UI lists missing
source positions and accepts only their dates with a reason. Current authority,
review locks, job state and original source hash are rechecked; resumes must pass
complete re-extraction, chronology, financial quality and mandatory enrichment.
A deferred guard observes the final atomic finalizer state before completion.
See processing `docs/partial-salvage.md` for limits, acceptance and rollback.

The new authenticated `complete_partial_date` RPC is intentionally user-facing
with current document authority and review-lock checks. `save_partial_date_draft`
is service-only and lease-fenced; the completion trigger is not client-callable.
The existing 58 production RPC catalog is unchanged; new support and date-completion
RPCs are covered by separate migrations and isolation tests.

Validation: all 24 test scripts passed under Node 22, including database isolation,
partial dates and rendered CSP. The complete prebuild and production build passed.
GitHub's new CI run did not start: its annotation explicitly reports failed recent
account payments or a spending limit. This is a billing gate, not a test result.
