# Shared database migrations

Fresh rebuild uses the separate, local-only reconstruction recipe below. The
recorded production timeline omits historical prerequisites and manual changes;
copying the canonical directory alone is insufficient. The initial failed run
is retained in [replay-acceptance-2026-10-22.md](https://github.com/formaexlabs/bankverto-web/blob/c82ccf8cadb758f18591de95c8ce6fd649ad2b2f/database/replay-acceptance-2026-10-22.md).
The superseding result is in [final-audit-2026-10-22.md](https://github.com/formaexlabs/bankverto-web/blob/c82ccf8cadb758f18591de95c8ce6fd649ad2b2f/database/final-audit-2026-10-22.md).

Bankverto Web owns schema deployment for the database shared with
`formaexlabs/bankverto-ocr-standalone`. The canonical Supabase CLI workdir is
`bankverto-web/database`; its migrations are in `database/supabase/migrations`.
The old top-level `supabase/migrations` directories in both repositories are
immutable historical source files. Do not deploy, rename, delete or extend them.
Existing regression tests still refer to those historical paths.

> **Production guardrail:** Do **not** run `supabase db push` against production
> while `20261128130500_unified_semantic_object_authority.sql` and
> `20261204000000_unified_v3_humanization_and_subscriptions.sql` remain in
> `database/supabase/migrations/` as historical references. Apply new reviewed
> migrations via the Supabase MCP `apply_migration` tool or the SQL Editor, and
> name each committed migration file using the exact recorded
> `supabase_migrations.schema_migrations` version timestamp.

## Recovered production history

On 2026-10-22, all 175 applied migrations were recovered from the production
`supabase_migrations.schema_migrations` records, including the initial schema.
Version IDs and names match the applied database history, rather than the
independently assigned filenames in the older repository folders. Some apparent
double timestamps are part of the recorded migration name and are intentional.
SQL statements retain their original content except for trailing statement
separator/whitespace normalization. Every recovered file was checked against a
checksum calculated directly from the stored SQL in Supabase. The checked-in
policy pins SHA-256 hashes of the recovered SQL and both repositories pin their
own historical files. No schema or migration-history rows were changed during
recovery. No application records or original bank statements were exported.

This is migration history, not a data backup. At the historical audit checkpoint the canonical directory had
176 applied files, including the final-audit foreign-key index migration. Additional forward migrations have since been applied. The
original 175 recovered files and all frozen legacy files retain their hashes.

## Rebuilding an empty local database

Install Docker and Supabase CLI (verified with CLI 2.121.0 and PostgreSQL 17).
From the repository root:

```sh
node scripts/prepare-local-database.mjs
```

Use the printed `workdir` in these commands:

```sh
supabase --workdir <printed-workdir> db start
supabase --workdir <printed-workdir> db reset --local
supabase --workdir <printed-workdir> stop --no-backup
```

The preparer creates a new temporary directory with a unique local project ID;
it accepts no CLI arguments, credentials, linked project or existing directory.
It verifies the migration policy and copies the canonical SQL byte-for-byte.
A SHA-256 manifest adds the hosted RLS prerequisite, six frozen historical SQL
sources, and one catalog reconciliation snapshot. The recipe includes every canonical migration plus seven supplemental sources;
its printed count includes proposed forward migrations too. The catalog snapshot
keeps its pinned source filename/checksum, but its temporary copy runs immediately
after the recovered baseline and before pending forward migrations. This prevents
baseline repair from overriding a future schema change. No canonical or applied
version ID is changed. The entire recipe is outside the deployment path and must
never be deployed or linked.

The supplements recover CA table creation, transaction identity normalization,
billing catalog activation, entitlement/policy changes, and remaining function,
grant, trigger-name and index differences identified from production metadata.
Their provenance is in `local-bootstrap/manifest.json`. No customer records,
auth accounts, provider IDs, secrets or storage objects are copied. Local
business fixtures are still required to exercise application flows. Destroy the
temporary workdir after stopping its containers. For every new migration, rerun
this recipe and compare the resulting schema/security metadata; a successful
SQL exit alone does not establish production equivalence.

## Making the next schema change

1. From this repository, run `supabase --workdir database migration new <name>`.
2. Edit the generated file. Never edit an already applied migration.
3. Run `npm run test:migrations` and the affected database regressions.
4. Use the local-only reconstruction recipe above to test the complete history
   in a disposable empty Supabase database. Never reset a remote database.
5. Review grants, RLS, function authorization and affected application behavior.
6. Link the intended target using
   `supabase --workdir database link --project-ref <target-project-ref>` and run
   `supabase --workdir database migration list --linked`.
7. Before any deployment, run
   `supabase --workdir database db push --linked --dry-run` and inspect the pending
   list. Against the existing production project, all versions pinned in `supabase/migration-policy.json`
   must already appear applied. Stop if any recovered migration would replay.
8. A single operator/deployment path applies the reviewed pending migrations with
   `supabase --workdir database db push --linked`. Then verify the resulting
   schema and the matching application flow.

There is intentionally no automatic database push in either application's CI.
Do not use `migration repair` merely to silence mismatches, and do not deploy
this production history to a different existing database without reconciling
that target's own history first. The Razorpay test project has its own history.
New changes needed by the processing service must land here before the worker
release that depends on them. The processing repository must not deploy SQL.

## 4 November 2026 upload allowance display

`20261104141412_statement_upload_allowance.sql` is applied in production through
the connected migration tool. Its proposed CLI-created version was aligned to
the recorded version before committing, with unchanged SQL. This adds only an
authenticated, read-only balance RPC; it does not change plans or quota rules.
It checks workspace membership and Personal ownership, and matches the existing
upload trigger's shared Free scopes, UTC month, reset waivers, and owner admin
exemption. The upload page refreshes this balance on focus and after a batch,
rechecks it before transfer, and retains server-authorized saved-upload retries.
The new RPC intentionally exposes only scoped aggregate allowance to members;
anonymous and service-role execution are revoked. Its security-definer advisor
finding is expected, as for the other authenticated workspace RPCs.
Run `npm run test:upload-allowance` and `npm run test:source-retention` for the
balance, access, selection and saved-upload regressions. Typecheck, targeted
lint, migration-integrity checks, the complete prebuild suite and production
build passed. The local reconstruction recipe was generated, but a full Docker
replay was unavailable in this environment; the new SQL was exercised in PGlite.


## 4 November 2026 account-specific Analytics

`20261104165715_account_scoped_analytics.sql` is applied in production through
the connected migration tool. The CLI-created proposed version was aligned to
the recorded version before committing, with unchanged SQL. The new guarded
`personal_analytics_for_account` RPC restricts all inputs to the account's
assigned statements in the caller's Personal workspace. Currency discovery,
gross cash flow, spending events, rankings, monthly charts and estimates share
that scope. Refund events follow the account receiving the source credit.
Archived accounts retain history; foreign, CA and missing accounts are denied.
The existing three-argument `personal_analytics` RPC delegates to this same
implementation with no account filter, preserving consolidated analytics and
unassigned statements. Plan gates and history limits remain enforced.
The new authenticated security-definer RPC is intentionally exposed with explicit
owner/account checks; anonymous and service-role execution are revoked.

`npm run test:account-analytics` covers financial isolation, exact amounts,
currency/date filtering, refunds, archived and empty accounts, reassignment,
tenant access, legacy parity, selector navigation and FY/reset links. The full
prebuild suite, production build, typecheck, targeted lint and migration checks
passed. Production scoped counts and anonymous ACLs were verified without writing
customer records. A local reconstruction recipe was generated; Docker replay was
unavailable, so the affected SQL was exercised in PGlite.

## Intentional service-only tables

The six no-policy RLS advisor findings are intentional: `bankverto_internal.platform_admin_owner`,
`public.cloudflare_ai_capacity`, `public.platform_security_events`,
`public.retired_provider_permission_reviews`, `public.statement_source_cleanup`, and
`public.transactional_emails`. Browser roles have no policies granting direct access.
Guarded RPCs expose only the designated-owner summary or scoped actions; worker
capacity, cleanup and email delivery remain service-only. Do not add permissive
policies to silence the advisor. The new service-only documentation migration
records this intent and adds the missing transactional email user foreign-key index.

## 29 October 2026 production release

The five continuation migrations are applied in production. The diagnostics
migration was applied by the connected migration tool and recorded as
`20261029054201_statement_format_diagnostics`; its previously proposed file
`20261028181302_statement_format_diagnostics.sql` was still unapplied and is now
aligned to that actual recorded version with unchanged SQL. No existing applied
version ID was edited or repaired.

The connected tool's confirmation session expired twice on provider backoff. The
remaining four CLI-created migrations were therefore applied through the authorized
SQL Editor in one transaction with their exact canonical version/name/SQL history
entries. Preflight checked the live schema and pending list; no baseline migration
was replayed. All new tables have RLS; service-only RPC ACLs were verified afterward.
This is a documented deployment fallback, not a migration-history repair. Continue
to prefer the linked CLI dry-run/push path when its credentials are available.


## Phase 3 recovery and cleanup release

`20261101094753_phase3_cleanup_recovery.sql` is applied in production.
Apply it before releasing the matching Phase 3 processing worker and web cron.
It adds a fixed seven-day recovery expiry, with seven days of rollout grace for
existing jobs, and a service-managed retention hold. Active leases protect live
work; expired held jobs cannot resume but retain their source and checkpoints.
Releasing a hold lets a subsequent sweep queue deletion. Expiry clears recovery
data without deleting canonical transactions or changing usage accounting.

Deletion failures back off independently in the RLS-protected, service-only
`source_cleanup_retries` table. A verified absence receipt clears retry metadata.
Each scheduled invocation drains multiple pages within bounded time/item budgets;
the existing daily fallback remains unchanged. Aggregate queue age and a 24-hour
backlog flag are exposed only to the authenticated internal cleanup endpoint.
The isolated PostgreSQL regression is `tests/db/phase3-cleanup-recovery.mjs`.
The full disposable Supabase reconstruction above remains a release check.

Browser upload resume references expire after 24 hours. Lookup keys use a random
browser seed and HMAC; values contain only opaque document IDs and expiry.
Custom TUS storage encrypts its resumable URL and excludes object-name metadata.
The browser seed lives alongside these records: this minimizes identifying
metadata in storage and does not provide protection against same-origin script
compromise. Logout/account change clears legacy and current resume/TUS records
and cancels active transfers. Stop transfer uses TUS `abort(false)`, preserving
saved statements for retry; deleting a statement remains a separate action.
Preparation, account assignment and dispatch have 60/30/60-second request
bounds, including response bodies. Transfers have a ten-minute overall bound
and retain the existing two-minute HTTP timeout. Cancellation also applies on
component unmount. Run `npm run test:source-retention` for these regressions.

The public retention notice and acceptance versions are updated for 1 November
2026, with seven days of previous-version signup compatibility. Statutory
recordkeeping and provider backup policies are unchanged.

## 1 November 2026 architecture audit release

The three reviewed migrations were applied through the connected Supabase migration
tool, which assigned versions `20261101094630` (precision), `20261101094753`
(recovery/cleanup) and `20261101094800` (retention notice). Their previously proposed,
unapplied filenames are aligned to these recorded versions with identical SQL.
No applied database version ID or pinned historical SQL was edited or repaired.
Post-apply checks confirmed numeric(20,4), seven-day rollout grace, retry-table RLS
and service-only worker RPC access. Mandatory external AI enrichment remains
enforced. Apply/list future migrations using these actual recorded filenames.


## 24 November 2026 checkpoint finalizer (installed; worker disabled)

`20261124134449_finalize_cloudflare_statement_checkpoints.sql` introduces the separate service-only `finalize_cloudflare_statement_checkpoints` ledger finalizer (leaving the existing Cloudflare and Groq RPCs unchanged), preserving the existing financial and quota checks. It requires all planned page checkpoints to exist, raises the bounded row ceiling to 10,000 and caps the JSON input at 24 MiB. The application must authenticate the checkpoint ciphertext before finalizing. The SQL checks the checkpoint manifest; it does not decrypt it. Existing workers and historical metadata remain compatible. The isolated regression uses synthetic rows and an in-memory database with stubbed downstream ledger persistence; it is not a full production-schema or load test.

Keep `BANKVERTO_CHECKPOINT_FINALIZER=0` (the default) until the canonical migration is reviewed, replayed and applied through the documented migration procedure. Then verify the service-only readiness RPC and both workspace flows before enabling it. Never replay an applied migration or bypass quota/lease checks. The new worker fails closed before paid extraction if readiness is unavailable. Run `node tests/db/cloudflare-statement-finalization.mjs` and `npm run test:statement-workers`.

The additive migration was applied through the connected migration service on 24 November 2026. Its recorded version is 20261124134449; the previously unapplied local filename was aligned to that version without changing the SQL. Production RPC readiness is true and execution remains service-only. Do not replay the earlier filename. Full-schema replay and actual workspace tests remain outstanding.
