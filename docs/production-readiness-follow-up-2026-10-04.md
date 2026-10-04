# Bankverto production readiness follow-up - 4 October 2026

Status: fixes deployed; conditional readiness. Payment/billing configuration remains excluded at the owner's request. This report records completed checks and the limits of those checks. It does not certify that every feature, browser, document format or legal obligation is perfect.

## Approved QA cleanup

The exact approved synthetic QA workspace, its client, two PDFs and ten transactions, the archived QA account and the QA budget have been permanently removed. The final database check found zero remaining records in each approved category and zero source-storage objects under the removed QA workspace prefix.

The original statement still has 129 transactions. The monthly consumed-upload ledger remains 5/5. Deleting documents intentionally does not refund consumed uploads.

Three ordinary derived exports created for verification completed on their first attempt, with 129 rows each and no job error. They use the normal seven-day retention period; original sources were not altered.

Earlier authorized infrastructure cleanup removed 55 obsolete deployments and 79 obsolete container images, preserved active releases and rollback copies, and purged both project CDN caches. Retention is one day for canceled/error/preview deployments and one week for production deployments. Historical bandwidth/storage billing figures are not evidence of measured reclaimed bytes.

## Deployed changes

- Statement deletion controls restored to the Statements and CA Documents views.
- Shared CA layout now handles absent/removed workspaces before presenting tool forms. Invitation acceptance remains accessible without an existing membership; server APIs and row-level security remain authoritative.
- Background exports use a shared-secret, lease-scoped processing bridge. The web deployment no longer needs the processing service's database administrator key to generate exports.
- Worker claim/read/complete/fail operations validate ownership, lease, exact generated file path and snapshot ordering. Dispatch-failure updates cannot downgrade another user's job or a leased/completed job.
- Export downloads require the requesting account, exact private storage path, current workspace access, completed status and a valid unexpired seven-day retention timestamp.
- Pending export references survive leaving/reloading the page, expire locally after seven days, and clear after download/failure/expiry. They contain no transaction rows.
- Calendar validation rejects impossible export dates.
- Dates across document and workflow views use explicit, unambiguous UTC formatting.
- Focus returns after confirmation dialogs; hook dependencies and rendering clocks are stabilized.
- Transaction amounts now display consistently between numeric ledger RPC results and decimal-string statement results. The display removes insignificant trailing zeroes, pads two decimal places, and preserves all meaningful extra digits. Source evidence, exports and calculations retain canonical values.
- CA pricing uses singular "1 staff seat". Enterprise copy describes requirements to assess before purchase rather than implying SSO, bespoke data residency or contractual SLAs are already supplied.
- Cookie Policy now discloses pending export references and resumable-upload local storage.
- Statement pagination recovers PostgREST's invalid-offset response by counting the same filtered, RLS-scoped records, then returning to the actual final page.

## OCR, enrichment and workload

Processing version 0.11.26 / validated-extraction-v9 is deployed.

One Tesseract data pass now supplies text and geometry. The labelled-column path no longer performs a duplicate OCR pass. OCR line reconstruction joins disjoint fragments on matching baselines while preserving native slanted lines. Ambiguous money/dates continue to fail for review rather than being guessed.

Optional NIM identity refinement is applied atomically only after the entire returned batch validates. Unknown fields, duplicate/out-of-range indices, invalid enum values and malformed batches are rejected. Capacity errors, insufficient remaining time and optional provider failures preserve the successful required primary enrichment. High-confidence readable payment-handle evidence avoids an unnecessary second model request.

The existing free models remain unchanged: GPT OSS 20B for enrichment and Gemma 4 for Money Assistant. No paid provider or model switch was introduced.

Money Assistant sends only authoritative scalar totals for the exact net-cash-flow shortcut, uses a shorter answer budget and a bounded request timeout, and rejects incomplete output. It falls back to a clearly identified calculated answer when the free provider cannot answer.

## Verification evidence

| Check | Result and scope |
|---|---|
| Python processing suite | 265 tests passed, including 45 enrichment tests, 12 export-bridge tests and 12 Assistant tests. |
| Database security/contract checks | 177 checks passed, including export storage path scope, foreign identity, expired/null expiry and revoked membership. |
| Web build | 83 application/API routes built successfully. This is a build count, not 83 independently clicked UI pages. |
| Web checks | TypeScript, nine non-database contract/export/routing suites and CI passed. |
| Lint | Zero errors; 32 existing advisory warnings. The report does not claim warning-free lint. |
| Production dependency audit | Zero known advisories at the time checked. |
| OCR local image/scan regression | All five expected financial rows matched amount, debit/credit direction and running balance in PNG, JPEG and scanned PDF fixtures. Approximate extraction times: 0.51, 0.46 and 0.51 seconds. |
| Original PDF read-only regression | Seven-page source extracted 129 rows using the structured PDF engine, approximately 1.6 seconds. |
| Background CSV | Completed first attempt; downloaded and verified 129 data rows and 23 columns. |
| Background Excel | Completed first attempt; downloaded and opened successfully; 129 data rows and 23 columns with consistent row width. |
| Export recovery | Reloaded while queued, reopened controls, restored Check export, downloaded 129-row CSV and cleared pending reference. |
| Synchronous Excel | UI reported Export prepared. Browser blob-download event was not captured; actual Excel bytes were verified through the background path. |
| JSON on Free | Correct entitlement rejection displayed. |
| Assistant provider outage | Earlier timeout produced the calculated fallback with the actual plan-scoped dates. |
| Assistant final live test | Updated release returned an AI answer for net cash flow; actual date range and authoritative totals matched. One successful request does not establish provider uptime or accuracy across all questions. |
| Source detail | 129 rows and exact opening/closing balance reconciliation visible. Inflow filter returned 18 rows; All restored 129. Source evidence expanded with row/page provenance. |
| Search/empty states | Missing ledger narration and statement filename returned clear empty results with working Clear recovery. |
| Planning forms | Empty account/budget creation was blocked by native required-field validation; no new account/budget was created. |
| Pricing and cookies | Personal/CA and monthly/annual switches worked. Cookie choices reopened and Essential only dismissed the dialog. |
| Final decimal/copy check | Both statement and ledger showed the same amount format; pricing showed singular staff seat. |
| Pagination overflow | Live page=9999 test exposed invalid-offset handling. Fix deployed and CI passed. Final browser retest was interrupted by the audit environment disconnect; it remains unverified live. |

## Page coverage and access scope

All 43 page templates in the web source were observed in a settled signed-in desktop state during this pass. This includes legitimate redirects, plan gates and no-workspace states; it does not mean every role-dependent feature was executed.

| Area | Routes and observed scope |
|---|---|
| Public and policy | /, /pricing, /privacy, /terms, /cookies; visible copy and desktop layouts reviewed. Pricing switches and cookie-choice controls exercised. |
| Authentication and recovery | /login and /signup redirected the current signed-in account to /workspaces. /forgot-password and /reset-password forms read. No email sent, password changed or new agreement accepted. Signed-out positive recovery/sign-up flows were not executed. |
| Workspace selection | /workspaces, /workspaces/new; only personal workspace remained after cleanup. New-workspace form read without recreating QA data. |
| Personal records | /dashboard, /statements, /statements/[id], /transactions, /upload; refresh, source evidence, direction filtering, search recovery and exports exercised. New upload is quota-blocked. Original source not edited or reprocessed. |
| Personal insights | /analytics, /assistant, /reports, /subscriptions, /merchant-memory; analytics and source totals reviewed; Assistant tested; advanced report gates and recurring empty state observed; original merchant rules left intact. |
| Planning/settings/support | /accounts, /budgets, /settings, /support, /billing, /admin; forms and visible settings read, native validation exercised, QA absence confirmed. Billing read-only; non-admin access denied. No support message or credential change sent. |
| CA tools after cleanup | /ca, /ca/clients, /ca/documents, /ca/review, /ca/requests, /ca/team, /ca/invites, /ca/rules, /ca/reconciliation, /ca/ledger, /ca/audit, /ca/reports, /ca/portal, /ca/upload, /ca/billing; missing-workspace recovery verified across all 15 routes. Existing positive QA workflow evidence belongs to the earlier audit; no new positive role/paid CA workflow was recreated after cleanup. |
| Invitation recovery | /ca/invite/accept; missing-token recovery observed and layout membership bypass verified. No new invitation sent or member added. |

## Remaining verification and launch limits

1. Billing/provider setup, paid checkout/webhook/invoice positive flows remain explicitly excluded. Disabled Checkout unavailable is expected until that stage.
2. A fresh live upload through the new OCR + required GPT enrichment release was not executed because the owner's free upload allowance is already 5/5. Do not reset or bypass consumed usage to call this verified. Local extraction and model-response regressions passed.
3. Actual mobile-browser/device testing was not available in the audit controls. Responsive code/contracts were checked; a physical/mobile viewport pass remains required for full consumer sign-off.
4. Retest statement pagination overflow after reconnecting the audit browser. The released code, typecheck and CI passed, but the final live redirect has not yet been observed.
5. Paid/admin/positive CA-member paths were not exhaustively exercised in this final signed-in Free account. Data access, quotas and relevant contracts were checked; gates do not prove positive paid workflows.
6. Free NIM availability is external and variable. Preserve bounded errors and the Assistant fallback. No claim of perfect OCR on arbitrary documents or perfect enrichment across every narration is justified by these fixtures.
7. This is a technical behavior/copy review, not legal certification. Owner-specific business, retention, contractual and jurisdictional facts need the responsible owner's confirmation before commercial launch.
8. The audit environment disconnected before the updated PDF/evidence files could be completed and saved. This Git-backed report is the durable current follow-up to the earlier audit.

## Release record

Processing: a4e6b023ca97ff8a8998dc44592b341432ac8335, version 0.11.26, READY deployment dpl_PhJbxucipTUAHBTzzdc37RUe8m5n, successful CI run 37220837177.

Web code verification: 3fadfe9bd48f6b08d471ac297d718abd0fd32865 (exact display), followed by 6c088c2ad705a66e1634ef798512e8da5f8dcdaa (pagination), READY deployment dpl_E6WRtJnvgcuVTT28SVpWUih2Qr1E, successful CI run 37222364210. Enterprise copy and this report are committed together in the following release; inspect repository history for its exact commit and deployment.

Final database read: approved QA counts and source prefix all zero, original transaction count 129, consumed uploads 5, three completed export jobs, one attempt each, no error.
