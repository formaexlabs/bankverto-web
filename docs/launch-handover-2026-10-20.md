# Bankverto — 20 October 2026 handover

The fixes below are live at https://bankverto.vercel.app. Launch sign-off remains open; switching to `.com` is not the only remaining item.

## Released in this continuation

- PR 134 fixes the reported export-panel layout. Manual, scheduled and Tally exports use a shared native dialog, with responsive fields, Close/Escape, keyboard focus containment and focus restoration. Opening a dialog no longer expands the report header. Drafts survive closing; scope changes reset export state.
- PR 135 recovers support submissions after an ambiguous timeout using an immutable request reference. Retries do not create another request or disclose another user's receipt. Support calls have deadlines; the Supabase deadline now also covers server and proxy clients. Recurring-payment amount comparisons use exact decimals.
- PR 136 displays authoritative support status and excludes resolved requests from active counts. Analytics and Reports validate actual calendar dates and date order before querying. Currency display retains source precision without floating-point conversion and trims only insignificant trailing zeros.

Latest production code: `1ac0f5ffad6bee1a7f63128912379ada11a67bb0`.
READY production deployment: `dpl_6NaMBHqzRQRJJkhEfFu4vtpK9s5r`.

## Verification

Full prebuild, TypeScript, changed-file ESLint, export and India checks passed. Behavioral regressions cover lost responses/concurrent support retries, participant isolation, immutable receipts, caller cancellation, authoritative inbox status, invalid date scopes, large amounts and tiny fractions. Export tests independently check Excel archives, literal formula-like content, Unicode and exact decimals. These are automated checks, not externally opened downloads or TallyPrime acceptance.

The 52-route matrix accounts for every source page: 47 owner route patterns and four anonymous auth pages were freshly inspected; the current owner practice has no documents, so CA document-detail evidence remains the earlier cumulative extraction test. The JSON observations preserve the initial CA support timeout and successful Retry. A page render/control inventory does not certify every control under every role.

The controlled same-owner support ticket completed reply, follow-up, resolved/in-progress transitions and final close. After release, Admin displayed the stored open status after the owner's reply and zero active tickets after resolution. Production rejected an impossible Analytics date and reversed Report dates, then loaded a valid report with exact readable totals. No document overflow was observed in these checks. Current tab warning/error capture and the inspected ten-minute runtime-error window were empty.

At 390 px, signup checkboxes are unchecked and 20 px, policy links are underlined and brand colored, and submission remains disabled. Password show/hide, empty sign-in/recovery validation and reset-without-session guidance were verified. No policy agreement, password change, signup or email delivery was performed.

Previous Personal Plus payment/entitlement/cancellation and isolated non-admin test capture/refund evidence remain accepted in `razorpay-provider-acceptance.md`. The prior complete Capital One sample succeeded in both workspaces. Carson's contradictory balances and Five Star's incomplete pages correctly produce explicit failures and zero invented transactions.

## Remaining gates

| Gate | Required completion |
| --- | --- |
| Domain and email | Owned `.com`, Resend DNS verification and SMTP, install live branded templates, enable Confirm Email, controlled verification/resend/recovery delivery, then Razorpay domain/URL checks. SMTP and Confirm Email remain off at the latest configuration inspection. |
| Commercial hosting | Resolve Vercel Hobby's non-commercial restriction through an applicable plan/hosting arrangement or evidenced permission. No purchase or agreement acceptance was made. |
| Operator and security operations | Verified supplier/address/grievance/tax records, applicable provider contracting/processing decisions, complete log inventory/India retention coverage and incident ownership. Backups were subsequently excluded by the owner on 20 October; no backup protection is claimed. Supabase is Free; no Vercel log drain was configured. The installed 190-day application-event purge ran on the last three inspected days, which does not prove comprehensive ICT-log coverage. |
| External acceptance | Actual completed/opened downloads, external TallyPrime import, provider-level paid CA/PAYG and eligible scheduled-export output, independent client role, broad labelled formats and realistic sustained load. Owner overrides and mocked bursts do not close these gates. |
| Browser upload continuation | The fresh two-file CA chooser attempt produced an invalid/empty selection before submission. File-URL permission guidance was provided. No new processing acceptance is claimed. |
| Cleanup | Final eligible storage/deployment cleanup after sign-off; preserve useful rollback and recoverable failed-source records. No permanent purge was performed. |

Cloudflare Workers AI's no-training commitment is confirmed. Stateful features, application/Gateway logging, operational metadata and legal/security exceptions remain distinct; no blanket privacy or DPDP certification follows from no training. The detailed provider/retention review and primary sources are in `provider-operations-verification-2026-10-19.md`.

Further detail: `launch-readiness-2026-10-19.md`, `launch-route-matrix-2026-10-19.md` and `launch-route-observations-2026-10-20.json`.

## Owner decisions later on 20 October

- Formaexlabs supplied as operator name and configured as BANKVERTO_LEGAL_NAME for production/preview. This does not claim incorporation or fill unspecified address, grievance or tax fields.
- Backups explicitly excluded by the owner; their absence is accepted as an outstanding recovery risk, not misreported as a verified backup.
- Frontend-only free hosting assessed: Netlify permits commercial use and supports Next.js, but this web repository owns four Vercel Queue callbacks and two Cron jobs. These need relocation/integration acceptance before a cutover. Keeping the commercial processing backend on Vercel Hobby leaves the hosting-terms issue unresolved. No migration or paid upgrade was initiated.
- Retention health applied to test and production: owner-only monitoring now identifies missing, disabled, failed, overdue or wrongly scheduled cleanup. Production returned healthy with the 03:17 UTC success. Automated database behavioral tests pass. Full infrastructure log collection is still not available from the current free configuration.

PR 137 release receipt: merged as 9ae4522d58cec66e20b84f4c327bf02ffc207154; production dpl_8pU2qB1Nq8et41KyhartfkdB9TLA is READY. Owner Chrome acceptance read the healthy retention result and last success, with no captured warnings/errors. Public Contact visibly displays Legally responsible supplier: Formaexlabs. No hosting cutover, paid service or backup was configured.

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
