# Bankverto launch-readiness checkpoint — 19 October 2026

## Decision

Launch sign-off remains open. The .com switch is not the only remaining task. This record distinguishes shipped fixes, directly observed production behavior, automated checks, restricted states and unverified operations. A page load or a passing source assertion is not verification of every control or role.

## Released fixes

- Processing PR 105: API 0.12.38 / validated-extraction-v36. Detect explicitly missing printed pages and contradictory dated source balances before financial finalization. Preserve strict extraction, timeout, lease and checkpoint guards.
- Web PR 127: cross-device token-hash authentication confirmation, safe redirects and recovery routing; enumeration-safe resend; prepared Bankverto email templates; compact Admin and Settings; clearer pricing, plan scope and page-credit terms; public catalog caching and reduced initial homepage dependencies; reconciliation reopen control; page/route type fixes.
- Web PR 128: valid CA/client UUIDs accepted for scheduled exports; scheduled_exports checked by API, database save and each new cron snapshot; downgraded schedules disabled; user claims restored after service operations; bounded schedule requests; authenticated HTTPS manual-download recovery; specific incomplete-source dashboard guidance.
- Web PR 129: personal account summaries and monthly activity retain source currencies. An INR account label must not relabel XXX transactions or combine different currencies. Exact decimal strings, ownership checks and twelve distinct activity months are preserved. Production browser acceptance confirmed: XXX 7.24 in the summary and XXX for all monthly source amounts; no console errors observed.

- Web PR 130: browser SDK requests have a 30-second fetch deadline while preserving caller cancellation and request options; stalled-request behavioral regression passes. Account detail uses an Account overview breadcrumb. Includes this evidence record and the 52-route matrix. Full prebuild, TypeScript and changed-file lint pass.

## Extraction evidence

Carson's bank-published six-page sample prints incompatible balances for the same dated checking account: previous balance 3,005.93 versus 445.28, and ending balance 6,682.22 versus 942.82. The loan sections are separate. The appropriate result is a specific conflicting_source_balances failure and no invented transactions.

Five Star's annotated PNG is printed page 1 of 5 and clips part of the transaction table; short dates do not establish a year. The appropriate result is incomplete_statement_pages and zero finalized transactions. Official publication does not make the sample a complete, consistent ledger. Both retained sources were retried on v36 and returned the specific new codes, zero transactions and no repeated page charge.

A complete original Capital One sample now extracts its three interest credits. Native PDF and its direct raster rendering were compared locally using production extraction functions. Live Personal and CA processing completed on their first attempts. Currency remains XXX because the ambiguous $ symbol does not establish an ISO currency.

Fresh production overlap test on 19 October:

| Workspace | Worker start UTC | Completion UTC | Attempts | Saved rows |
| --- | --- | --- | ---: | ---: |
| Personal | 13:06:01.036801 | 13:06:20.843362 | 1 | 3 |
| CA | 13:06:16.615606 | 13:06:37.572126 | 1 | 3 |

The worker intervals overlap. Both persisted 2013-01-31 / 2.49 / credit / 1189.42, 2013-02-28 / 2.25 / credit / 1191.67, and 2013-03-31 / 2.50 / credit / 1194.17. Each has one processing acknowledgement; both originals are absent from private source storage after successful finalization. Client and workspace scope remained distinct. These are two overlapping jobs, not a saturation, 30-file, long-document, provider-exhaustion or throughput-SLA test.

Earlier two-file synthetic CSV batch persisted four exact rows and removed originals. Historical category mistakes remain historical evidence; later fixes preserve manual corrections rather than rewriting records silently.

## Automated validation

- Backend: 1,080 tests pass, with two dependency deprecation warnings.
- Web PR 128: full prebuild suite, TypeScript, webpack production build and Vercel review/production builds pass. 464 database checks passed at that point.
- Web PR 129: 471 database checks pass, including exact large decimals, unknown currency, mixed-currency separation, twelve-month grouping and cross-account denial; TypeScript and changed-file lint pass; Vercel review and production builds ready; production alias serves commit 511df88c0845a10cf09cf25b2d3e5bd48ad21fbc.
- Scheduled export tests exercise valid UUIDs, role boundaries, unavailable entitlements/configuration, fail-closed errors, RLS, idempotency, quota-preserving snapshots, disable and downgrade prevention. Test and production migrations keep empty search_path and no anonymous execution.
- Behavioral coverage is not independent penetration testing or real-user accessibility/CWV evidence. Private GitHub Actions runner allocation/billing remains an operator issue; review deployments run the prebuild checks.

## Browser and feature evidence

A separate 52-route matrix records every page, distinguishing live states from gated or blocked flows. Personal and CA navigation, upload/detail/review flows, workspace selection, billing and pricing, Settings and support pages were inspected. Personal account create/rename/archive/restore and statement assignment, a budget, merchant correction/memory, CA client creation, a manual invoice, reconciliation match/ignore/reopen and practice rename/restore were exercised using synthetic/public sample data.

Desktop plus selected 390 px mobile and 768 px tablet checks found no document-level horizontal overflow on the recorded routes. Mobile navigation, homepage transaction/workflow interactions and pricing product/interval switches were exercised. This does not substitute for every control at every width, a real screen reader session or every paid/CA role.

Live manual CSV/Excel requests prepare successfully; PR 128 provides an authenticated HTTPS retry link. Browser download capture timed out, including the HTTPS link, so a completed file transfer and externally opened CSV/XLSX are not claimed. Background snapshot/queue behavior has automated evidence; a full eligible paid production scheduled run remains unverified.

Anonymous auth pages were also inspected after a successful local signout. Login show/hide and empty-field validation work; signup has unchecked terms/adult choices and disabled submission; recovery blocks empty email; reset without a session gives recovery-link guidance. A missing confirmation token returns the specific incomplete-link error. These UI checks do not verify real mail delivery.

## Authentication blocker

Production custom SMTP is OFF and Confirm Email is OFF at the latest inspection. Resend was selected by the owner; its signed-in account has no verified domain, and the owner confirmed that bankverto.com has not yet been purchased. An owned DNS-verified sender is needed before entering sending credentials and an authorized sender directly in Supabase SMTP settings. Credentials must not be committed or pasted into chat. Bankverto confirmation, recovery, magic-link and email-change templates and token-hash routes are ready in source; they are not installed/live merely by deploying the frontend.

After SMTP delivery is working, install the templates, enable Confirm Email, and verify a controlled new registration, denied pre-confirmation login, branded delivered email, cross-device confirmation, expired/reused links, resend and recovery. Password entry/change and final account-creation acceptance require user participation where applicable. Do not enable public confirmation against an unconfigured restricted built-in sender and label delivery tested.

## India privacy and operations review

Primary source: MeitY Gazette G.S.R. 846(E), 13 November 2025, https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf . Rule 1 gives phased commencement: Rules 1, 2, 17–21 immediately, Rule 4 after one year, and Rules 3, 5–16, 22–23 after eighteen months. Do not represent all provisions as already operative or declare complete DPDP compliance.

Implemented controls include itemized processing notices and recorded upload acknowledgements, separate optional Assistant AI choice, adult account confirmation, scope-based access, private storage, source/checkpoint cleanup, privacy-request routes/public email, session revocation and metadata-only security events. Production has no anonymous EXECUTE on the reviewed definer routines; all reviewed definer functions configure search_path. Selected application security events have a 190-day retention job. This is not evidence of full provider ICT logs or of future one-year DPDP retention coverage.

Owner evidence still needed: actual legal supplier and address, named grievance contact/business telephone, tax status where applicable, commercial hosting permission, AI/personal-financial-data processing permission and provider contracts/transfer safeguards, complete log inventory and retention/location evidence, incident ownership and operating request/refund processes. Publish only verified business facts. Plan an applicable nomination/right-request process and review future retention and breach duties before their relevant commencement; do not impose a generic GDPR deadline or claim a privacy checkbox creates contractual provider safeguards.

## Cleanup inventory

At the pre-final inspection, three private export objects were all over seven days old and their export links expired. They are candidates for Storage-API deletion after final verification, not SQL metadata deletion. Original failed statement inputs remain referenced and recoverable; completed sources were absent. Preserve current production and a useful rollback deployment. Older reviews/errors/cancelled deployments require exact inventory and deletion review. The requested cleanup condition (website verified) is not yet met, so destructive cleanup is not reported as completed.

## Remaining launch gates

1. SMTP/provider sender setup, live branded templates, Confirm Email and real controlled email verification/recovery.
2. Owner Admin and format-coverage UI now inspected; both synthetic AI benchmark actions complete with valid schema. Non-owner denial remains verified. A real customer-ticket reply/resolution flow is still separate from an empty inbox check.
3. Personal Plus paid-account activation, isolated non-admin Test Mode capture/refund, entitlement display and cancellation are already verified in `razorpay-provider-acceptance.md`. Remaining: provider-level paid CA/PAYG acceptance, a completed eligible scheduled export, actual downloaded files, external Tally import and a broad independently labelled source corpus. Do not repeat the verified Plus run merely because a later checklist omitted it.
4. Realistic sustained concurrent-load/provider-capacity testing and applicable accessibility/manual assistive-technology acceptance.
5. Verified supplier, grievance, provider and security-operations facts above.
6. Final all-state retest, eligible deployment/storage cleanup, then domain migration and integration URL/redirect checks.

## Continuation evidence — owner session and Resend

Web PR 131 is merged as `177d17969c0766e51cc19c5bbc4f0bd1f9e72e82`; production deployment `dpl_4CzxPuwEqEDKGedqZ8Qe1WhP9nP3` is READY and serves bankverto.vercel.app. It fixes the shared 48-pixel input rule stretching signup checkboxes, gives consent links persistent underlines/dark brand color, centers both auth legal footers and public copyright at all widths, and bounds Admin requests. Full prebuild, TypeScript, changed-component lint and review/production builds passed. Review signup desktop/390 px and sign-in 390 px had no document overflow; consent boxes measured 20 px with 1 px first-line offset and 12 px gap.

Owner Admin and coverage pages now load. The payment panel reports all 10 paid plans and five PAYG packs active. This is configuration evidence, not a new charge/refund/settlement test. Both fixed eight-row Cloudflare synthetic benchmark modes returned valid schema. Production-tuned mode completed faster on that fixture but still missed expected classifications. The fixture and measurement code live in processing `app/qwen_shadow.py`; this small test does not establish broad statement accuracy. The web and processing runtime error scans returned no clusters for the inspected 30-minute window. No web log drain was configured at inspection.

The 58 authenticated definer entry points were reviewed separately in `database-definer-review-2026-10-19.md`. A forged export-cleanup receipt gap in client deletion was fixed, tested and applied to test/production. Full deletion regression and 471 database checks pass. Tally XML parser/exact-balance and Excel archive/Unicode/exact-decimal regressions pass; external TallyPrime import and real browser-downloaded content remain unverified.

Resend sign-in is now available, but the account contains no sender domains. The owner confirmed that bankverto.com has not been purchased yet. Vercel merely lists it without an active DNS zone; that is not a registered, verified sending domain. Public custom SMTP and branded delivery therefore depend on the domain purchase/DNS phase. No sending credential was created or exposed, and production SMTP/Confirm Email remain off at the latest inspection. Templates are still prepared source files, not installed/live. Resend's development sender is restricted to the account's own recipient and is unsuitable for public signups. See the template README for exact SMTP values and the verification sequence.

Current provider sources checked on 19 October: https://developers.cloudflare.com/workers-ai/platform/data-usage/ and https://www.cloudflare.com/service-specific-terms-developer-platform/ confirm the no-training commitment. The standard-inference retention commitment allows stateful/logging/caching and legal/security exceptions plus operational metadata. Source uses the direct Workers AI endpoint; the privacy page already states these boundaries. No complete privacy/compliance certification or operator confirmation flag was inferred. The self-serve agreement also has a free-service credit-card-information restriction: https://www.cloudflare.com/terms/ . Keep that applicability review separate from no-training claims.

An additional read-only check of the existing two-page Impact Bank sample returned incomplete_ocr_table in approximately 72 seconds with no writes. It is a rejection/coverage limit, not successful broader-format acceptance. The existing Carson/Five Star safety outcomes and complete Capital One dual-workspace evidence remain as recorded above.

The owner selected keeping legal/operator records unverified. This does not close those launch gates. No obsolete deployments, expired exports or recoverable failed originals were deleted during this continuation; final verification and exact cleanup review remain pending.

CA owner acceptance: created a synthetic client and previewed, created, disabled and edited a unique synthetic literal rule in the owner practice. The rule remains disabled. This is operator-override acceptance, not proof of a purchased CA Solo/Firm entitlement or future application to a statement.


## Scheduled export scaling correction

Web PR 133 was reviewed on READY deployment `dpl_GTpeEWQMzB5vkWV4V86VJguAAkF7` and merged as `8fdb69987a01127f980370f074d275be94ea85de`. Full prebuild, TypeScript and changed-file lint passed. The scheduler and machine-route behavioral checks now also run in deployment prebuild.

Production deployment `dpl_5owL67t1v39NK1rJhhNRJ7EWGPuD` is READY and serves bankverto.vercel.app. A manual run through the signed-in Vercel Cron Jobs UI logged `bankverto_export_cron_sweep` with outcome `queued` at 18:24:52 UTC, then the new protected queue callback logged `bankverto_export_schedule_sweep` with outcome `idle` at 18:24:53 UTC on the same deployment. This directly verifies production cron-to-queue-to-processing-bridge wiring and idle termination. It does not verify an eligible paid-plan overnight export or load capacity. No secret was read or entered for the check.

The former daily cron stopped after three schedules globally. It now publishes a versioned sweep message; a separate protected queue consumer handles one database claim, publishes the stable export ID, acknowledges that snapshot and durably schedules continuation until idle. Database entitlement/locking/snapshot checks are unchanged. Export publishing, acknowledgement and continuation failures are retried; malformed messages and repeated failures are bounded. Metadata-only outcome logs omit IDs and financial content. The new queue trigger is included in the exact machine-route allowlist.

Behavioral tests drain nine ready schedules plus one skipped schedule in one sweep, test duplicate cron publication, send/ack/continuation failure recovery, idempotent acknowledgements, idle termination, invalid payloads and bounded retries. This removes the three-per-day implementation cap; it does not establish production throughput or a tax-season SLA.

Owner production browser acceptance additionally saved a daily JSON schedule with the next UTC date and disabled it again. Database inspection confirmed daily/json/enabled=false and no last error. This verifies settings persistence through the current owner override; an eligible purchased-plan overnight run and its downloaded file remain outstanding.

## Paid-account evidence correction

The owner correctly identified an overbroad remaining-work summary. The 18 October acceptance record already verifies the separate non-admin test account with Personal Plus, 20 uploads/350 pages, captured simulated renewal, processed full refund and cancellation request. It also records the live captured Plus payment and repaired entitlement, with the existing renewal cancellation preserved. These completed checks remain accepted; they do not establish provider-level CA/PAYG, live refund/settlement, terminal cancellation or an actual scheduled renewal. See `razorpay-provider-acceptance.md` for receipt references and exact scope.

## Continuation — 20 October 2026

PR 134 is merged as `388538de3b8ccd1b9785c1b316fb19ded034e528`; production deployment `dpl_GQND99NsTNKBrzgtACjMq5VzRHQ7` is READY. The reported CA header expansion was reproduced and fixed with shared native export dialogs for manual, scheduled and Tally exports. Native Escape/Close, initial focus and trigger focus restoration were observed. Dialog drafts survive closing; changing scope resets export state. On desktop the header remains approximately 117 px, and at 390 px it remains approximately 229 px, while the dialog is open. Neither viewport has document overflow. Manual empty-CA CSV preparation succeeds; the HTTPS transfer capture still timed out and is not certified as a completed download.

The next reliability correction adds an idempotent support-request reference so a retry after a lost response returns the original receipt without modifying it or revealing another customer's request. Support reads/writes have explicit deadlines. The shared Supabase fetch deadline also covers server and proxy clients. Recurring-payment price-change comparisons use exact decimals instead of floating-point conversion. Behavioral tests cover ambiguous/concurrent support retries, participant isolation, immutable content, caller cancellation and large/tiny decimal differences. Full prebuild and TypeScript passed; the final deployment is recorded separately after release.

Current provider/account verification is in `provider-operations-verification-2026-10-19.md`. Concrete open items include commercial hosting permission/plan (Vercel Hobby), Free-plan provider log retention, backup/restore arrangements and the missing operator/grievance identity and operating confirmations. The installed 190-day application-event purge ran successfully on the last three inspected days; it is not comprehensive ICT-log coverage. The owner's deferral of SMTP to the owned domain is preserved.

PR 135 is merged as `93d3f92d593923684941eaa159515cc86114c0f5`; production deployment `dpl_GrJzbsuyQjKe3NRiA6mEwSJkXii2` is READY. Its review and production builds completed. The follow-up live audit found the Admin inbox assumption described in the route matrix; that correction is accompanied by actual component-handler regression tests. Analytics and Reports now validate calendar/range inputs before querying, and display currency amounts without binary-float conversion or loss of source fractions. Only insignificant trailing zeros are removed for display. The updated full prebuild and TypeScript checks pass.

The controlled support owner loop completed reply, follow-up, close, resolved/in-progress transitions and final close. This is a same-owner receipt, not an independent customer/owner role certification. Current live render coverage, auth mobile checks and the recovered CA workspace-access timeout are preserved in the route observations rather than summarized as universal success.

## Final release receipt — 20 October

PR 136 is merged as `1ac0f5ffad6bee1a7f63128912379ada11a67bb0`. Production deployment `dpl_6NaMBHqzRQRJJkhEfFu4vtpK9s5r` is READY and aliased to `bankverto.vercel.app`. The final review deployment was `dpl_J5CTDLwfQFFxiPbL8MpGewyGbtTg`. Production acceptance confirmed that an owner inbox reply shows stored `open` rather than invented `in_progress`, resolved tickets count zero active, and the synthetic ticket ends closed. Analytics rejects 2026-02-29; Reports rejects a reversed date range; the valid report renders exact trimmed decimal totals and no document overflow. Current browser warnings/errors and the inspected ten-minute runtime error window were empty. Full prebuild, TypeScript, changed-file ESLint, export and India checks pass.

A fresh two-file synthetic CA upload was attempted through the documented browser file chooser. The selected files reached the page as an empty/invalid selection and were rejected before submission. Browser file-URL permission guidance was provided; no new document or processing success is claimed. Earlier dual-workspace extraction receipts remain valid. This failed browser transfer does not establish an application extraction failure.

No domain, SMTP, payment, legal-identity confirmation, provider purchase, permanent storage purge or old-deployment deletion was performed. These are not silently marked complete. The short handover is `launch-handover-2026-10-20.md`.

## Subsequent owner decisions — 20 October

Formaexlabs is now the owner-supplied operator name, configured as the public supplier name in web production and preview. Do not infer registration, address, grievance or tax status. Backups were explicitly excluded by the owner; do not treat backup implementation as an authorized remaining task, or report it as verified. Provider-wide log retention remains partial. PR 137 adds owner-only health monitoring of the existing database purge, including stale, failed, missing/disabled and wrong-frequency detection; it does not archive provider logs or enable paid drains. Frontend-only hosting on a commercial-permitted free provider is technically feasible after moving four Vercel Queue callbacks and two Cron jobs; keeping the commercial processing backend on Vercel Hobby leaves the terms issue unresolved.
