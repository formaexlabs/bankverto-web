# Bankverto security hardening — 20 October 2026

Status: verified security changes are deployed to production; both aliases and live backend health checked. Authorization migration applied to TEST and PROD; scoped regressions, container tests and web production build passed. This is a focused security improvement review, not a complete penetration test, ASVS certification or launch acceptance.

## Scope and method

Used relevant guidance from both uploaded security bundles: AppSec role, threat modeling, secure code review, API security, secrets management, dependency scanning and fixer policy. Reviewed Next.js/React/TypeScript BFF boundaries, FastAPI/Python service and parser boundaries, and latest Supabase authorization overrides. Unrelated offensive, malware and OSINT workflows were not invoked.

Reviewed local bases: web `1f7d814f6244ef5c0181bbf20660138561ff549a` and processing `126bddbca6f4b65776b1c141cb98699e4f1f4eaf`. Their trees exactly match remote main trees `c38af00b788e2d03999f6fe06ac38fece94243a1` and `94c3c57216dcdee36902f01ec8dae59fbff29176`. No unrelated remote source changes are overwritten.

Boundaries: browser identity → BFF → authenticated SQL/RLS; BFF/queue → processing; job capability → worker; hostile statement bytes → Python/native/JVM parsers; provider model output → canonical financial records. Protected resources include tenant statements, service credentials, plan allowances, exports and canonical money/date values.

## Findings and implemented changes

| ID | Evidence and outcome | Classification | Change |
|---|---|---|---|
| SEC-01 | Latest dispatch token function trusted retained membership rows directly. A nonowner CA uploader/manager with a known job ID could obtain a capability after downgrade; old uploaders also bypassed current client scope. Backend accepts that capability without another actor-membership check. | Medium, source-confirmed authorization gap; CWE-863; ASVS V4.1.1/V4.2.1. No live exploitation against other users. | `20261020121000_processing_dispatch_current_access.sql`: canonical current manager permission; original uploader additionally requires current membership and current document/client scope. Actual owners and designated platform admin retain intentional access. Applied to TEST and PROD. |
| SEC-02 | Full production environment was inherited by extraction and JVM/Tesseract descendants; these parsers do not need database/provider/shared service credentials. No parser RCE was demonstrated. | Defense in depth; no standalone exploit severity assigned. | Explicit operational environment allowlist, private HOME/cache/config/temp and exclusion of service credentials, unknown future variables, Python injection and JVM options. |
| SEC-03 | Review image decode occurred before the pixel cap. Fresh upload admission already constrains reachability, so an externally exploitable denial of service was not demonstrated. | Defense in depth. | Check dimensions before `load()` or conversion. |
| SEC-04 | Both processing manifests pinned pypdf 6.19.0, within new maintainer advisory ranges. | Confirmed affected dependency; vendor Moderate advisories. Application exploit not reproduced. | Upgrade both manifests to pypdf 6.21.1; installed and tested locally. API release version 0.12.39. |

SEC-01 chain: web `app/api/process/route.ts`, migrations `20261009063326_isolated_ca_workspace_lifecycle.sql`, `20261013160000_ca_uploader_processing_dispatch_parity.sql`, `20261010120630_cloudflare_ai_cutover.sql`; processing `app/main.py` functions `valid_dispatch_token`, `submit_job`, `internal_worker`.

The dispatch patch prevents minting or retrieving tokens after access loss. Already held bearer tokens retain their original expiry, up to two hours; actor-bound immediate revocation was not added. No live tokens were read, rotated or deleted. Blanket invalidation could interrupt legitimate queued work and is outside this patch.

Parser environment restriction reduces inherited exposure; it is not an OS sandbox or protection against same-UID process/file access. A nonroot container USER change remains unimplemented pending hosting port 80 and runtime filesystem acceptance.

## Corrected false positive

The initial source review incorrectly said a table-level REVOKE leaves corresponding column privileges. The first executable regression disproved that claim. PostgreSQL explicitly revokes corresponding column privileges too: https://www.postgresql.org/docs/17/sql-revoke.html . Both TEST and PROD report `has_column_privilege('authenticated','public.workspace_members','client_id','UPDATE') = false`.

The unnecessary column revoke was removed before release. The regression now asserts the existing lockdown. SEC-05 is rejected, not a vulnerability or a newly fixed permission issue. This correction supersedes the earlier local draft and conversation summary.

## Verification

| Check | Actual result |
|---|---|
| Backend full offline synthetic suite with pypdf 6.21.1 | 1,083 passed; two existing dependency deprecation warnings. |
| Parser environment, image crop, extraction budget | 15 passed. |
| Worker delivery/environment/crop after API version bump | 21 passed. |
| Public complete sample through actual bounded native PDF and image OCR | Three expected rows each; exact dates, amounts and directions matched. No AI/provider request. |
| Actual OpenDataLoader/JVM conversion under filtered environment | Markdown and JSON produced successfully in private scratch; subprocess group and scratch removed. |
| Existing database regression suite | 471 checks passed. |
| New actual-helper PGlite dispatch regression | Passed owner, Personal owner, manager, scoped uploader, platform admin; downgrade, reassignment, removal, foreign identity, missing identity, lifecycle and grants. |
| Real TEST Supabase authenticated fixture | Passed positive uploader/manager/Personal owner, downgraded CA-owner positive, downgraded uploader/manager denial, reassigned client denial, foreign caller denial and grants. All synthetic identities/subscriptions/documents/jobs/tokens rolled back. |
| Web prebuild and typecheck | Passed. |
| Web optimized production build (webpack, real public Supabase catalog configuration) | Passed. Initial attempt without public configuration failed at pricing prerender, then configuration was supplied; no source workaround was introduced. |
| Independent source reviews | Backend and SQL/test wiring reviewed; no blocking errors. Runtime verification corrected the ACL false positive. |
| Static checks | Python AST, Node syntax-only and git whitespace checks passed. |
| PROD migration receipt | Applied; inspected function contains current membership, current document scope and canonical manager helper. Anonymous minting and authenticated token validation remain denied; authenticated minting stays enabled. |

Regression files: `tests/processing-dispatch-current-access.mjs` and `tests/sql/processing-dispatch-current-access.sql`; backend `tests/test_parser_environment.py`, `tests/test_source_crop.py`. New web regression is wired into prebuild/processing-status; backend suites are included in Dockerfile.vercel offline verification.

The PGlite fixture stubs plan/admin lookup. The real TEST fixture exercises actual functions, entitlement resolution and authenticated role. Neither result establishes all production RLS paths or external acceptance.

## Other reviewed controls and limits

No new confirmed BFF violation was found in inspected auth/redirect, upload/process, billing, source/export, CA/client mutation, support, queue and cron paths. Source checks showed authenticated handlers, owner/manager checks, server-selected prices, safe redirects, cross-site mutation rejection, signed queue/authenticated cron exceptions, requester-scoped expiring private paths, UUID validation before PostgREST interpolation and CSV/XLSX formula neutralization.

Backend provider hosts/source buckets are fixed; shared-secret/capability checks, worker leases/heartbeats/deadlines/process-group cleanup and admission limits exist. AI annotations cannot replace canonical money/date/currency/source fields; the assistant exposes no model tools. Database admin singleton, export scope and deletion/physical-cleanup guards remain intact in inspected source.

Supabase security advisors still list the 58 intentionally authenticated SECURITY DEFINER entrypoints, five service/internal tables with RLS and no client policies, and paid-tier leaked-password protection disabled. Do not remove needed RPC execution or add permissive policies merely to silence advisors. Relevant remediation references:
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy
- https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

ASVS coverage is partial: V2/V3 source authentication/session boundaries; V4 current access regression; V5 injection/model-output/formula checks; V7 sanitized errors; V8 private paths/cache; V12 parser/resources. This is not a full ASVS pass, infrastructure retention certification or all-feature launch sign-off.

## Dependency evidence

Maintainer sources checked 20 October 2026:
- https://github.com/py-pdf/pypdf/security/advisories/GHSA-f54x-cmq8-qg57 — arrays/dictionaries, fixed 6.21.0.
- https://github.com/py-pdf/pypdf/security/advisories/GHSA-cgf9-327m-v77c — content streams, fixed 6.21.0.
- https://github.com/py-pdf/pypdf/security/advisories/GHSA-5hx5-vpf9-5wcv — JPEG loading, fixed 6.21.1.
- https://pypi.org/project/pypdf/6.21.1/ — published 17 October 2026, Python >=3.9.
- Next advisories GHSA-2464-fhr4-w9xw, GHSA-p3m5-59mp-jv5r, GHSA-673q-mjm6-r5xr and GHSA-vcvr-r3jv-pc5j: existing web lockfile Next 16.4.1/sharp 0.35.5 already meet checked patched versions.

This was a selected primary-source advisory check, not a complete transitive CVE/license/SBOM scan.

## Authorization and rollback

Initially the uploaded audit skill's OS sandbox policy blocked execution on this host. On 20 October the user explicitly approved overriding those uploaded skill restrictions and using normal synthetic testing, build and deployment workflow. That approval also covers the fixer-policy human-review gate for these concrete patches. No further permission is needed for this release.

No hosting, backup, credential rotation, payment, legal/retention-policy or user-data deletion change is included. Auth SMTP/Confirm Email stays deferred to the owned-domain phase. Existing external download/Tally, sustained-load and provider/legal/retention gaps are not closed by these tests.

Before merge, revert the isolated local code commits if necessary. After release, processing can roll back to the prior known build under owner review, with the dependency/environment exposure documented. Avoid restoring the known stale-membership SQL gate: repair forward if a legitimate role is rejected. Existing token expiry remains unchanged. A future emergency invalidation or database rollback needs its own concrete operational plan.

## Final production receipt — 20 October, 11:10 UTC

- Web PR 138: https://github.com/formaexlabs/bankverto-web/pull/138 ; merge `1dd600fd9f49fb03e9e01fd93d58bcead0c43152`. Production `dpl_5AUmPZkDGZ6aMvoiY8fcBBKWtDap` READY; bankverto.vercel.app resolves to this deployment.
- Processing PR 106: https://github.com/formaexlabs/bankverto-processing/pull/106 ; merge `8997f8f7b239ef79a81f8e1aa1e83ee6c0b723c9`. Production `dpl_HeF6xbiEgQ6o6bhSuM1dJTFNKVJ5` READY; backend alias resolves to this deployment. Container verification: 622 passed, one existing gotrue deprecation warning.
- Live backend /health returned HTTP 200, API 0.12.39, Cloudflare Qwen configured and no configuration error. Pipeline remains validated-extraction-v36.
- Owner Chrome Personal overview, CA overview and Admin rendered successfully after the web release, with no captured browser errors. This was a scoped post-release check, not another all-page/all-feature acceptance sweep. Workspace chooser screenshot: docs/proofs/security-release-2026-10-20.png.
- Vercel post-release error/fatal log queries for both deployment IDs returned no groups in the inspected 10-minute window. This is a bounded early signal, not sustained production-load evidence or complete log coverage.
- Carson original public PDF still yields conflicting_source_balances; Five Star cropped sample still yields incomplete_statement_pages. No finalized rows were produced. Complete public sample produced three exact rows through both native and raster paths.
- TEST query found zero persisted @security-fixture.invalid identities after transaction rollback. No customer source, transaction or live capability was deleted or exposed.
- GitHub Actions checks failed before runner steps (existing account execution limitation); local suites and Vercel build tests supplied the executable evidence. Two redundant manually requested deployments were canceled while queued, retaining automatic Git production releases and avoiding duplicate builds.
- Source code and database security changes in this review are live. Remaining previously documented domain/email, external import/download/load, provider/legal/retention and rootless/immediate-capability-revocation limitations are not represented as completed. Hosting remains Vercel; the owner deferred the commercial plan decision and excluded backups.
