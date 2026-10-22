# Shared database migrations

**Fresh rebuild is currently failing.** The 2026-10-22 Docker/Supabase replay
failed at migration 23; supplying the hosted RLS prerequisite exposed missing
CA-table creation at migration 36. See the [recorded acceptance result](replay-acceptance-2026-10-22.md).
Do not treat the recovered history as a verified standalone fresh bootstrap.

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

This is migration history, not a database data backup or a claim that every
manual schema change has been captured. Fresh-database replay requires
Supabase's PostgreSQL services and extensions. It was attempted in a disposable
Vercel Sandbox and failed; see the acceptance result above. An integrity check
alone does not establish successful replay.

## Making the next schema change

1. From this repository, run `supabase --workdir database migration new <name>`.
2. Edit the generated file. Never edit an already applied migration.
3. Run `npm run test:migrations` and the affected database regressions.
4. In a disposable local Supabase stack, run
   `supabase --workdir database start`, then
   `supabase --workdir database db reset --local` to test the entire history.
   These commands need the Supabase CLI and a local container runtime. Do not
   reset a remote or production database.
5. Review grants, RLS, function authorization and affected application behavior.
6. Link the intended target using
   `supabase --workdir database link --project-ref <target-project-ref>` and run
   `supabase --workdir database migration list --linked`.
7. Before any deployment, run
   `supabase --workdir database db push --linked --dry-run` and inspect the pending
   list. Against the existing production project, the 175 recovered versions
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

