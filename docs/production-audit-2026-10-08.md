# Bankverto implementation and release audit — 8 October 2026

Free Personal and CA workspaces are enabled. Paid checkout is unavailable: paid catalog rows are inactive and have no Razorpay plan IDs. A plan flag is not proof of a finished workflow. Pricing now makes availability explicit. Annual billing has the same workflow availability as monthly billing.

## Plan implementation

| Plan | Implemented workflows in source | Availability / outstanding work |
| --- | --- | --- |
| Personal Free | PDF/CSV/JPG/PNG imports, password-protected PDFs, extracted transaction review, merchant/category enrichment, basic dashboard, analytics, budgets, CSV/XLSX exports, basic Money Assistant | Enabled; 5 uploads / 500 pages each UTC month. Unsupported or ambiguous statements can fail or require review. |
| Personal Plus | Free workflows; financial accounts, extended analytics, advanced budgeting, subscription calendar/price-change checks, longer assistant history | Paid checkout disabled; 50 uploads / 5,000 pages. Priority queue scheduling is not implemented. |
| Personal Pro | Plus workflows; reports, cash-flow summaries, JSON export, longer assistant history | Paid checkout disabled; 250 uploads / 20,000 pages. Scheduled exports and a distinct Personal advanced rules product are incomplete. |
| CA Free | Scoped clients/documents, source evidence, review queue, basic reconciliation, CSV/XLSX exports | Enabled; 5 uploads / 500 pages, 1 seat, 5 clients. Free CA uploads are shared across practices owned by the same account. Personal allowance is separate. |
| CA Solo | Custom merchant/category rules, ledger mapping, Tally XML export, JSON export, audit trail | Paid checkout disabled; 2,000 pages, 1 seat, 25 clients. Shared 30-file batch ingestion is implemented; full disposable-upload/retry browser verification remains outstanding. |
| CA Practice | Solo workflows; client portal, team roles and client assignment, review sign-off, practice activity/reports | Paid checkout disabled; 10,000 pages, 5 seats, 100 clients. Invoice matching, full QuickBooks/Xero integrations, priority scheduling and a promised support SLA are not implemented. |
| CA Firm | Practice tools with larger quotas | Paid checkout disabled; 30,000 pages, 15 seats, no fixed client limit. Firm automation, webhooks, scheduled exports and complete accounting integrations remain unfinished. |
| Enterprise | Configurable catalog and contact route | Not provisioned as a product. SSO, dedicated capacity, contractual SLA, regional processing and residency commitments require implementation and contracts before sale. |

Names such as `global_banks`, `all_features`, `priority_support` and integration flags in legacy entitlement data must not be presented as tested universal support. Format diagnostics describe observed supported layouts, not all banks or all documents.

## Changes in this release

- Warm limestone/obsidian/ember design, stronger sans-serif hierarchy with selective editorial type, dashboard summary and upload focus, clearer pricing status, consistent navigation and panels.
- Workspace panel reveals and homepage scroll motion; reduced-motion preference cancels or skips animation. No essential content is hidden awaiting animation.
- Reused the shared footer and confirmation dialog; removed unused combined stylesheets and a duplicated footer destination. Plan changes and cancellations preserve failures inside the dialog and refresh the current route.
- Corrected obsolete quota copy across dashboard, billing, pricing and terms to match the applied independent Personal/CA allowance migration.
- CA reconciliation rejects malformed JSON, non-object bodies, invalid IDs and unsupported statuses before mutation. Updates remain constrained to the authorized workspace. Rules validate category and rule IDs.
- OCR retries a bounded number of weak narration words using the actual raster. It never modifies date, amount or reference fields. Source and repaired spellings are retained as review evidence. Independent OCR narration disagreement remains reviewable. AI enrichment cannot drop one or two final alphabetic characters from an otherwise complete source name.
- Processing release 0.12.13 and extraction checkpoint version v24 prevent old checkpoints from masquerading as newly processed output.
- Privacy notice now explains retention criteria and separates user content from usage/billing/security records. Terms identify the quota clarification without falsely recording a new terms acceptance version.

## Live verification follow-up

Live route inspection found that `/support` redirected visitors to login. It now provides public contact and privacy-request information, while the authenticated request tracker remains behind account authorization. CA support stays scoped to signed-in practice users. The public Start free CTA now opens signup. No anonymous access to saved support requests is granted. OCR comparison evidence is now displayed directly in source review. Malformed workspace cookies are decoded safely, three retired routes share one redirect implementation, and an empty CA practice points to adding a client before upload. The restricted format-coverage page also retains its primary heading.

## Verification

- All 12 pre-existing web test suites passed, including 284 database security/entitlement checks.
- Added executable request-boundary tests cover malformed bodies, manager authorization, workspace scope and resolution ownership.
- Rendered pricing tests verify disabled checkout, current plan routing, product/workspace isolation and truthful availability.
- TypeScript and production Next.js build pass. ESLint has no errors; pre-existing warnings remain and must not be represented as a clean warning-free audit.
- Backend: 521 pytest tests pass. Real Tesseract synthetic benchmark: 10 of 11 exact recovery; the severely aliased rotated scan is rejected with `ocr_balance_mismatch`, as the benchmark requires. This is a synthetic corpus, not proof of universal bank-statement or name accuracy.
- Route/control inventory contains every current page and API route plus source controls. Static inventory does not prove every button was exercised in an authenticated browser.

## Remaining release conditions

Production readiness is not complete. An existing signed-in Personal/CA QA session was used to inspect live page loads, desktop overflow across Personal and CA routes, pricing toggles, required-field validation, transaction filters, source evidence and keyboard cancellation/focus return in a destructive confirmation dialog. No destructive action was confirmed. A disposable test environment and additional staff/client sessions are still required for a full write-operation and role matrix; payment tests require configured Razorpay sandbox credentials. No real user documents were uploaded, deleted or charged during this audit. The cloud browser cannot reach the local development server. Unauthenticated API probes through the Vercel connector were inconclusive where the connector classified HTTP 401 as deployment authentication failure; this is not evidence that every API path was exercised.

Before paid launch: configure provider plan IDs, verify webhook idempotency with sandbox events, test cancellation/refund and invoice paths, and restrict the advertised catalog to workflows actually delivered. Implement or remove unfinished advanced features.

Before making jurisdiction-specific legal promises: verify the legal operator name, postal address and registration/tax details; obtain actual provider agreements/DPA and transfer safeguards; document configured backup/log retention and breach response; set a truthful refund process, grievance contact and applicable legal review. A website policy cannot remove mandatory consumer rights or guarantee protection from lawsuits. The supplied Neue Corp font is licensed for personal use only and has not been deployed commercially.

Supabase advisors report 44 authenticated SECURITY DEFINER RPC exposure warnings (intentional RPC entry points; authorization must continue to be regression tested) and disabled leaked-password protection. The latter was not enabled because the project is constrained to the free tier. No schema/access grants were broadened for this release.

## Primary privacy references checked

- ICO, [the right to be informed](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/): purposes, retention, recipients and clear notices. Its guidance is under review following the Data (Use and Access) Act.
- MeitY, [Digital Personal Data Protection Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf): staged commencement; do not assume every provision is already in force.

No legal-compliance certification is asserted.


## Continuation release — design and rules lifecycle

- Replaced the home with an editorial composition, an interactive four-transaction source preview, selectable Import/Review/Export explanations, truthful allowances and practical questions. Sample amounts are labelled as examples. Motion respects reduced-motion preferences.
- The shared workspace system now uses calmer tracking, sentence-case table headers, row focus feedback, composed empty states, upload progress bars and batch summaries. Auth, pricing, legal, error and 404 surfaces use the same warm palette. No new fonts or third-party design libraries were installed.
- Workspace page search supports Ctrl/Cmd K, native modal focus handling, arrow keys, Enter and Escape. Destinations retain the selected CA workspace and are derived from resolved navigation access; managers’ tools are omitted for client/staff navigation. APIs still enforce permissions independently.
- CA rules now have a complete create / sample-preview / edit / enable-disable / delete lifecycle. Preview reads up to 200 recent practice transactions and up to 500 enabled rules, identifies literal Unicode matches and conflicting overrides, and does not mutate transactions. Previewing an existing rule verifies its workspace reference. Category access is checked before writes. Mutations stay bound to the manager’s workspace and plan, with server audit events.
- The earlier bulk-upload status was too broad: the shared uploader already accepts up to 30 files and is reused for CA clients. It has direct resumable transfer, password handling, sequential dispatch and quota pauses. This release adds progress and navigation-away feedback. Closing the browser before transfer and dispatch finish does not guarantee upload completion; backend processing continues after dispatch.
- Switching the selected practice remounts client page state so editors, selected clients and pending forms do not carry into another practice. Pending-deletion clients are excluded from upload choices; the API/database still enforce upload access. Workspace cookie decoding is shared.
- Removed 178 obsolete global home selectors after moving the new home styles into a scoped CSS module. Existing pricing/auth styles were retained where used.
- Regression checks: 14 web suites pass, including new executable rules API tests for lifecycle, literal matching, conflicts, malformed payloads, manager/plan rejection and workspace/category scope. Database fixture checks remain 284. TypeScript and production build pass; lint has zero errors and 33 warnings in existing effect/navigation patterns. The mobile contract was updated because rules now use record lists rather than a table.

This release completes the rules lifecycle and shared design pass; it does not establish paid launch readiness, scheduling, external integrations, invoice matching, enterprise SSO or contractual SLAs. Those entries remain visible in the audit until implemented or explicitly removed from the product scope. No operator identity, legal contract, payment credential or data-retention configuration has been invented.


## Continuation release status — 8 October 2026

Application changes were merged in PR #36 at commit `bdde8974eb4fd2fcae96c527487062ddbb6417a7`. Both push and pull-request CI passed for the final reviewed application commit `79335c32007d7ccbc2ee0f90ed4b88de8f6a15e4`.

Production publication is blocked by Vercel's free daily deployment allowance. An explicit production deployment request returned HTTP 402, resource `api-deployments-free-per-day`, message “more than 100”, and `retryAfter: 86400` seconds. Vercel's [official limits](https://vercel.com/docs/limits#deployments-per-day-hobby) list 100 deployments per day for Hobby. No upgrade, security change or preview promotion was made. The public site continues serving the prior production release, commit `7161b730e19f63bab1c99eedf094d571db509d47`.

The initial preview deployment `dpl_ANLSHabQy2TQRs9H1wwzsvrRPyxo` is READY and was inspected through the provider's existing temporary share link. Its commit is `e8d0b7ae2ee3ea57404034345d39e636760acdb7`; it contains the landing and shared design changes but predates the practice-state reset and ArrowUp search follow-ups. All four landing transaction samples updated the selected source description and amount, and Import/Review/Export controls changed their corresponding explanations. Pricing product and billing-interval controls responded, paid checkout stayed disabled, and signup, sign-in, password recovery, privacy, terms, cookies and public support rendered. The inspected desktop pages had no document-level horizontal overflow. No account was created, no terms were accepted, no recovery email was submitted, and no financial data was changed. Preview verification does not establish production environment parity or the full authenticated write/role matrix.

Release continuation: after the provider allowance resets, build the current main branch with production settings, wait for READY, confirm the assigned production domain and repeat the authenticated keyboard, practice-switching and upload/rules checks with disposable fixtures and appropriate role sessions. Keep the previous production deployment available for rollback. Outstanding product and legal requirements above remain tracked; they have not been deleted to imply completion.


## Resumed release — production publication and ledger lifecycle

The deployment allowance accepted a new production build on 8 October. Deployment `dpl_FKYDGotvkiSsocya3hzNWVgoSotQ` is READY at commit `4714e424f73ad0f094904a15fad1bf17fe9684f4`, with `bankverto.vercel.app` assigned and no alias error. This supersedes the earlier blocked-publication status. The public landing transaction selection and workflow controls were exercised successfully. An existing signed-in QA session also verified page-search filtering, ArrowDown focus and Enter navigation to Transactions. Only one CA practice is available in that session, so cross-practice browser verification remains outstanding.

The follow-up completes the ledger mapping create/edit/search/delete UI. Its API rejects malformed bodies, overlong values, unavailable categories and unauthorized roles/plans. Creation returns a conflict when the category already has a mapping, rather than overwriting it. Edits preserve category and creator identity, constrain the row to the authorized practice, and record audit events. Deletion requires the same permissions and reports missing rows or failures without claiming success. Existing RLS and database category-scope triggers remain in force; no migration or expanded grants are needed. New exports use updated mappings; previously stored export snapshots keep their values.

Failed confirmation actions now return an explicit failure and keep errors inside the dialog for Personal planning, budgets, merchant corrections, CA team removal, dashboard statement deletion, statement sign-off, period locking and ledger deletion. These requests have a 30-second client timeout. A timeout can leave the server outcome uncertain; reloading the relevant list establishes the current saved state.

Local validation: all 15 web test scripts pass, including 284 database checks. The new executable ledger suite covers lifecycle, duplicate conflicts, request validation, role/plan denial, category/practice/row isolation, creator preservation and audit outcomes. Executable tests exercise eight confirmation callbacks with rejected responses, network errors, timeouts and successful responses. TypeScript and production build pass; lint has zero errors and the same 33 warnings. PR #37 CI and the merged main workflow (run `37777958501`) both passed all test, lint, type and build steps. The merged application commit is `badbb604f7a00e070994bd3e5edf5b6dd065ccd2`. Production deployment `dpl_9b25wkCpxd4PbPRQb6BpvHkF1mzG` is READY, assigned to `bankverto.vercel.app`, and has no alias error. The public domain rendered the revised ledger page and its truthful CA Solo gate in the signed-in Free QA session. Paid-plan ledger writes and the full cross-role browser matrix remain unverified; their request behavior is covered by executable API tests.

The saved QA statement still contains `PROF SACHI` in its original extracted narration. Its record reports a previously confirmed correction. The extraction/enrichment fix does not retroactively invent missing letters in saved records; reprocessing from the actual PDF or a verified manual correction is needed to establish a fuller spelling. No statement was reprocessed, altered or deleted during this browser check.

Scheduled exports, external webhooks, invoice matching, complete accounting integrations, enterprise services, payment validation and verified legal/operator details remain outstanding as listed above.

Release health check: the existing processing deployment returned HTTP 200 with version `0.12.13`, OpenDataLoader `2.5.11`, Tesseract `0.3.13`, and required AI enrichment configured. No processing code was changed in this follow-up. A screenshot of the published landing was captured after release.
