# Client portal and download acceptance — 21 October 2026

## Release

Web [PR 145](https://github.com/formaexlabs/bankverto-web/pull/145) merged as `d007e32c6aa8e70e7e6fd4da890f4a33460596e3`. Production deployment `dpl_CbcFxiGJ1EPd94P58FysWg6stUTr` is READY at https://bankverto.vercel.app. Processing remains at `b25d29dd2cd3e01e231e3337d37506ed1182cd92` / 0.12.40; no extraction algorithm was changed in this release.

## Fixed

- The client portal ordered `client_documents.created_at`, but that link table has only `document_id` and `client_id` in both production and TEST. Its ignored error disguised linked statements as an empty account. It now queries `documents`, joins the client link, explicitly filters the workspace and client, and orders real document timestamps with an ID tie-breaker.
- Authentication, membership, entitlement, client and document read errors now show an unavailable state rather than false empty or plan-required results.
- The former 50-document cap is now a bounded page size with previous/next navigation and an exact total. Clients with more than 50 documents can reach older statements.
- Linked clients no longer see manager-only scheduled-export and Tally controls on the portal or document list. Manual exports remain available; server authorization remains independently enforced.
- Statement processing panels now have the shared 24 px section gap, separating them from balance panels in both workspaces.

## Verification and limits

| Check | Observed result |
| --- | --- |
| Ordinary client, real TEST Auth + PostgREST/RLS | Signed in through Chrome; the practice link opens the portal; 51 client-linked statements appear with total 51, 50 on page one and one on page two. An initial cold request reached the existing access timeout; Retry succeeded. |
| CA document detail | Linked statement displays the INR 5.25 transaction and source evidence. Editing fields are disabled; delete and sign-off controls are absent. |
| Foreign client boundary | Same-practice sibling statement renders the unavailable/404 page. Native authenticated foreign-client export, client scheduling and client Tally requests each return 403. Actual TEST RLS sees 51 documents, zero sibling documents, and no manager permission. |
| Personal document detail | Synthetic personal statement displays INR 5.25, retains editable counterparty fields, and has the same 24 px processing gap. |
| Responsive UI | Portal at 320 px has no document overflow and reaches page two. Final desktop portal has 50 rows and no scheduling/Tally buttons. Both final detail views have no document overflow. |
| Prior uploaded visual reports | Viewed all six available PNG references. Current footer copyright is centered; sign-in/sign-up legal links are centered; policy links are brand colored and underlined; 20 px checkboxes align to the first text line. The older scheduled-export layout issue had already been replaced with dialogs in the previous cleanup. The missing `1(1).png` remains unavailable. |
| Production regression | CA document list retains manager scheduling controls; the existing Personal statement renders all seven transactions, loaded categories and corrected spacing. Settings contains account, billing, data/support and device-session sections, with no policy acceptance or diagnostic panel. Captured warning/error logs for these production checks were empty. |
| Automated verification | New server-render and export-control tests pass; all 471 database checks pass; export archive/polling tests and TypeScript pass. Complete prebuild suite passed; final production build passed locally and on Vercel. Scoped ESLint has zero errors and one existing effect-state warning in the document list. |

The TEST fixtures were explicitly synthetic: two ordinary identities, a simulated CA Practice subscription, a simulated Personal Pro subscription, 52 CA documents and one Personal document. Completed rows were seeded to verify permissions, rendering and exports. They do **not** establish upload/extraction accuracy, provider payment activation, signup consent, or email delivery. No legal acceptance was recorded for these identities.

## Downloaded artifacts

Authenticated HTTP requests retrieved actual response bytes, checked MIME type, saved files and parsed their contents. CSV and JSON in each workspace contain exactly one transaction with amount `5.2500`. Both Excel files have intact ZIP/XML structures, one data row and that exact amount. The CA files exclude the sibling client's `999.99` transaction.

The manager Tally preview returned one ready transaction and zero issues. The downloaded XML parses and contains one INR 5.25 Payment voucher with balanced ledger entries. **No external TallyPrime import was performed.** The synthetic company and ledger names are examples, not verified external accounting records.

Chrome's export dialog reported “Export prepared”, but its download-event hooks timed out, including the repeat-download link. This run therefore verifies downloaded/parsed HTTP files; it does not certify the local Chrome save dialog or opening the workbook in an external spreadsheet application. An initial unauthenticated HTTP response was correctly identified as a Vercel access page and excluded from acceptance. The successful file checks used a temporary, authenticated preview-access link, subsequently revoked.

Artifacts and hashes are in [the evidence manifest](proofs/acceptance-2026-10-21/manifest.json). The [CA detail screenshot](proofs/client-detail-2026-10-21.png) shows the corrected panel separation with synthetic data.

## Uploaded guidance

All eleven source archives were inventoried and safely extracted as regular files; symlinks were skipped. Relevant instructions from the project specifications, ODL verification procedure, React/web guidelines, frontend design/testing, Bencium audit/conventions, no-AI-slop, Humanizer, legal/privacy/vendor review and UI/UX Pro Max packages informed this continuation. Outfit's OFL was inspected; the existing licensed fonts were preserved. Older NVIDIA/Lambda/public-endpoint suggestions were not substituted for the current Cloudflare architecture. The UI/UX search specifically supported distinct error/empty states and announced errors. This is not a claim that every unrelated skill or every file inside the packages was used.

## Retention and cleanup

Production's security-event retention job is active at `17 3 * * *`; its latest inspected run succeeded at `2026-10-21T03:17:00.233149Z`. The configured target is 190 days. This verifies that application cleanup job, not complete provider/infrastructure log retention or an India-wide log archive.

The temporary TEST identities, all 53 statements and their fixture workspaces were deleted after acceptance. TEST returned to one pre-existing user and zero documents; no fixture users or workspaces remain. The signup consent trigger remains enabled. No production customer data or source files were deleted. The temporary preview share link was revoked, local test credentials/session material removed, and the browser viewport restored.

## Still required

- `.com` cutover, verified Resend SMTP and branded live verification/resend/recovery tests; Confirm Email remains off under the owner's domain-first decision.
- External TallyPrime import and an external spreadsheet-open/local browser-save check; provider-level CA/PAYG and eligible scheduled-export output acceptance where not already evidenced. Prior separately verified Personal paid-role acceptance remains accepted.
- Broader independently labelled statement formats and realistic sustained concurrent-upload/worker acceptance. This release's seeded fixtures and offline bursts do not close these gates.
- Verified operator address/grievance/tax facts, applicable provider contracting/processing decisions, complete log-retention inventory and incident ownership. Formaexlabs is the supplied operator name; missing facts were not invented. See [the existing provider record](provider-operations-verification-2026-10-19.md).
- The commercial-hosting decision remains expressly deferred by the owner; backups remain excluded at the owner's request. Neither is reported as newly verified.
- Older production deployment and expired-storage cleanup remains conditional on final acceptance; preserve the current deployment and useful rollback/recoverable sources. This continuation did not perform that permanent purge.

This receipt adds positive client-role, document-detail and file evidence to the [previous complete route cleanup](CLEANUP-VERIFICATION-2026-10-20.md). It does not replace that route inventory with a claim that every page was freshly retested in this continuation, or certify that domain switching is the only remaining launch task.
