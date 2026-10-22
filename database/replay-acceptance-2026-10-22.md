# Fresh-database replay acceptance - 2026-10-22

Historical attempt: **FAILED**. Superseded by the separate local reconstruction
and catalog comparison in [final-audit-2026-10-22.md](final-audit-2026-10-22.md).

Status of the original unmodified replay: **FAILED**. Execution is no longer blocked by missing local tools. The recovered 175-file history is not sufficient to build Bankverto from an empty Supabase database without additional prerequisites.

## Environment and input

- Source commit: `24799627a4b12bf444844e17ae619e73d2552327`.
- Disposable Vercel Sandbox, 4 vCPUs / 8 GB memory, no exposed application ports, no production credentials, no copied customer data, persistence disabled.
- Docker Engine 29.1.3; Supabase CLI 2.121.0 installed from the npm registry.
- Supabase PostgreSQL image `public.ecr.aws/supabase/postgres:17.11.0.004` (production currently uses PostgreSQL 17.6; both are major version 17).
- All 175 uploaded SQL files matched the committed SHA-256 policy before execution.

## Observed failures

| Input | Completed before failure | Failing migration | PostgreSQL error |
| --- | ---: | --- | --- |
| Unmodified canonical workdir | 22 / 175 | `20260923185618_tighten_security_definer_function_grants.sql` (23rd) | `42883`: `public.rls_auto_enable()` does not exist |
| Same history with the hosted RLS prerequisite supplied locally | 35 / 175 | `20260924064238_20260924000100_phase7_rls_hardening.sql` (36th) | `42P01`: `public.ca_document_requests` does not exist |

Both attempts used the real Supabase CLI `db start` command, which initialized a local database and applied migrations sequentially. Neither used a mock SQL engine, skipped failing statements, or modified any of the 175 applied SQL files. The CLI removed its containers on failure. A subsequent Docker volume inventory was empty, so the diagnostic run did not resume the first partially migrated database.

## Diagnosis

The production database has a `public.rls_auto_enable()` event-trigger function and the `ensure_rls` trigger, but their creation is not included in the recovered migration history. A read-only catalog query confirmed their production definitions. The diagnostic SQL in `replay-evidence/hosted-rls-prerequisite.sql` reproduces that prerequisite in a disposable local database, with browser-role execution revoked. It is evidence for the second attempt, not a production migration or an accepted complete bootstrap.

After supplying that prerequisite, the policy-hardening migration references a CA table that has not been created. The older frozen file `supabase/migrations/20260924000000_ca_workspace_collaboration.sql` contains the creation of `ca_document_requests`, `ca_rules`, `ca_reconciliation_items` and `ca_ledger_mappings`; that file is not present in the production-recorded 175-file timeline. This is evidence of application DDL outside the recorded history, not merely a CLI tooling problem.

Do not insert that older file into the production deployment path or run it against production as a workaround. It contains historical policies for retired features. A complete fresh-database bootstrap or a validated greenfield schema baseline must be reconciled separately, then tested through the complete migration sequence and resulting schema/security assertions. Further failures after migration 36 remain unknown.

## Acceptance decision

- Source-file integrity: passed (175 / 175).
- Execution against a fresh Supabase PostgreSQL database: failed.
- Complete schema reconstruction: not passed.
- Application/RLS equivalence to production: not established by this replay.
- Production and Razorpay test database changes: none; Supabase access was read-only.

The machine-readable observations are in `replay-evidence/acceptance-2026-10-22.json`. The disposable sandbox is stopped after evidence extraction; no snapshot is retained.

## Reproduce

Use a disposable machine with Docker and Supabase CLI 2.121.0. Copy `database/supabase` into a temporary workdir and run `supabase --workdir <temporary-directory> db start`. This reproduces the unmodified failure. For the diagnostic second attempt, start from a new empty workdir/database and copy `database/replay-evidence/hosted-rls-prerequisite.sql` to `<temporary-directory>/supabase/roles.sql` before running the same command. Do not use a linked project, remote database URL or production environment variables. Destroy the disposable containers and volumes afterwards.
