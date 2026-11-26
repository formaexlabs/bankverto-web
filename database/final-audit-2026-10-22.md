# Final code and database audit — 2026-10-22

Follow-up: the development-only braces advisory recorded below was resolved by
removing the affected dependency chain. See the
[remediation and verification](https://github.com/formaexlabs/bankverto-web/blob/fdf2a74f1cea95bc97f3d7e983fc0728ec70fd1b/docs/records/security-and-policy/dependency-advisory-remediation-2026-10-22.md).
The full dependency audit now reports zero vulnerabilities.

The fresh-database blocker is resolved through a separate, reproducible local
reconstruction recipe. The production migration directory remains an accurate
applied-history record; it is not independently sufficient to bootstrap an
empty database. The initial failed attempts are retained as historical evidence.

## Changes completed

- Upgraded processing Pillow from 12.3.0 to 13.0.0 in both dependency manifests.
  The installed Python runtime dependency audit now reports no known
  vulnerabilities. The official [Pillow release notes](https://pillow.readthedocs.io/en/stable/releasenotes/13.0.0.html)
  document the new release.
- Removed the CA audit endpoint's call to the retired team-directory RPC.
  Production has intentionally revoked authenticated execution of that function.
  The endpoint now identifies the signed-in actor from its authenticated session
  and retains IDs for other historical actors; workspace/plan gates remain.
- Applied five additive foreign-key indexes in production as migration
  `20261022165747_final_audit_foreign_key_indexes`. Live definitions were checked.
  Supabase's performance advisor now reports zero uncovered foreign keys.
  The migration bounds lock wait to 3 seconds and statement time to 30 seconds.
- Added a local-only rebuild preparer and SHA-256 prerequisite manifest.
  All 175 recovered production SQL files and both repositories' frozen history
  remain unchanged. The new applied index file is also pinned by the policy.
  Migration regression tests now allow subsequent forward files without
  assuming the canonical directory forever contains exactly 175 files.

## Fresh replay and catalog comparison

The preparer copies 176 canonical files unchanged into a newly created,
unlinked temporary workdir. Seven supplemental files recover six historical
schema changes and a final production-catalog snapshot. The hosted RLS helper
is provided through local `roles.sql`. Supplemental files never enter the
canonical production deployment path.

Actual Supabase CLI `db start` and `db reset --local` both exited successfully
with all **183 local migrations**. No migration statement was skipped. The
comparison was repeated after reset. Production credentials, auth accounts,
bank statements and customer rows were not copied into the sandbox.

| Public application metadata | Production | Fresh local | Differences |
| --- | ---: | ---: | ---: |
| Tables and RLS flags | 50 | 50 | 0 |
| Columns, types, defaults, nullability | 492 | 492 | 0 |
| RLS policies and expressions | 69 | 69 | 0 |
| Function definitions | 131 | 131 | 0 |
| Function security/search path/role execution | 131 | 131 | 0 |
| Authenticated SECURITY DEFINER signatures | 58 | 58 | 0 |
| Table/view role privileges | 52 | 52 | 0 |
| Constraints | 255 | 255 | 0 |
| Triggers and enabled state | 64 | 64 | 0 |
| Index definitions | 177 | 177 | 0 |
| Enum definitions | 3 | 3 | 0 |

Environment: disposable Vercel Sandbox, Docker 29.1.3, Supabase CLI 2.121.0,
local PostgreSQL 17.11.0.004; production PostgreSQL 17.6. This comparison covers
the public application catalog. It does not assert equality of all
provider-managed schemas, extension patch versions, data or hosted settings.

The snapshot pins six live function definitions, three function permission
corrections, two historical indexes, one trigger name and one table grant
that were absent or differed after replaying the recorded/frozen history.
Its deliberately future local version makes it run last. It is never a
production migration.

See [README.md](README.md) for the exact local rebuild commands,
[manifest.json](local-bootstrap/manifest.json) for provenance/hashes, and
[final-audit-2026-10-22.json](replay-evidence/final-audit-2026-10-22.json)
for machine-readable results. Read-only comparison queries are in
[catalog-metadata.sql](replay-evidence/catalog-metadata.sql).

## Verification

Both source trees were downloaded and all 1,029 baseline blob hashes matched
GitHub. Web baseline was `19aeb589c7b735bf102b8d4435831cb3865996d1`;
processing baseline was `a82fe091c49491b5359512c375498592c04a463d`.

- Web complete root suite: 86 tests passed after changes. The suite executes
  the root CJS/MJS regression files, including database lifecycle fixtures.
- Web `npm run test:db`, migration integrity, local workdir regression,
  workflow audit, ESLint, TypeScript and production build passed.
- Build used synthetic public Supabase URL/key values in isolation; it did not
  use production credentials or prove live provider integration.
- `npm audit --omit=dev --json`: zero reported vulnerabilities.
- Processing full pytest suite after upgrade: **1,149 passed**, two dependency
  deprecation warnings. Offline synthetic OCR benchmark passed.
- Processing `Dockerfile.vercel` built successfully, including its separate
  **675-test** offline verification stage and parser/OCR preflight.
- Updated installed Python dependencies: `pip-audit==2.9.0` exited zero.
- Both repositories' immutable migration checks passed.
- GitHub Actions runners remain blocked by the account billing/spending limit.
  Checks above were executed in the isolated sandbox, not claimed as passing
  hosted CI runs.

## Database security and housekeeping

All 50 public tables have RLS enabled. Both public views use security-invoker
semantics. No public storage buckets, invalid indexes, or exact duplicate
indexes were found. No expired processing leases, pending statement-source
cleanup, or orphan statement objects older than 24 hours were found.

The 58 authenticated SECURITY DEFINER routines have explicit search paths and
no anonymous execution. Authorization/helper/trigger bodies were reviewed
alongside the existing offline isolation and lifecycle regressions. These
warnings were not cleared by indiscriminately revoking legitimate application
access. This is not exhaustive runtime fuzzing of every function.

Five tables without browser policies are intentionally service-only and deny
browser grants. Security-event retention cron is active; its last successful
run at audit time was 2026-10-22 03:17 UTC. The two failed historical jobs were
retained for diagnosis. No customer records, financial history, source recovery
files or operational evidence were deleted.

The disposable database was stopped without backup; no Docker volumes remained.
The sandbox was then stopped with persistence disabled and no retained snapshot.

## Remaining limitations

- Full development dependency audit still reports the unpatched
  [braces advisory GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)
  through the Next ESLint development toolchain. No patched braces release
  exists at audit time. Runtime dependency scans are clean. A forced downgrade
  of the Next ESLint configuration is not an appropriate remediation.
- Supabase leaked-password protection remains disabled on the current plan;
  enabling that premium feature requires a plan change.
- Seventeen unused-index information findings remain, including the five new
  foreign-key indexes. There are no exact duplicate definitions. Removing
  protective indexes based only on a recent usage counter is unwarranted.
- Python emitted Supabase/gotrue and Starlette TestClient/httpx deprecation
  warnings; neither failed tests or the vulnerability scan.
- No real payments, external AI requests or private customer upload workflows
  were exercised. This is schema/source/offline acceptance, not a data-backup
  restore test or a production integration certification.

