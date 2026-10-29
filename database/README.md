# Shared database migrations

Fresh rebuild uses the separate, local-only reconstruction recipe below. The
recorded production timeline omits historical prerequisites and manual changes;
copying the canonical directory alone is insufficient. The initial failed run
is retained in [replay-acceptance-2026-10-22.md](replay-acceptance-2026-10-22.md).
The superseding result is in [final-audit-2026-10-22.md](final-audit-2026-10-22.md).

Bankverto Web owns schema deployment for the database shared with
`formaexlabs/bankverto-processing`. The canonical Supabase CLI workdir is
`bankverto-web/database`; its migrations are in `database/supabase/migrations`.
The old top-level `supabase/migrations` directories in both repositories are
immutable historical source files. Do not deploy, rename, delete or extend them.
Existing regression tests still refer to those historical paths.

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

This is migration history, not a data backup. The canonical directory now has
176 applied files, including the final-audit foreign-key index migration. The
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
