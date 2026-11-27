# Gemini audit continuation — 27 November 2026

## Source and scope

This continuation integrates draft PR #304 (109 changed files) with the deployed
AI-first statement-processing revision from PR #305 (`103c231fbccb0c9b2bdeb7c4927f96f3f9c94210`).
The reconnected browser session was successfully read from beginning to end: all nine exchanges in “Bankverto Codebase Audit & Tally Export”, including the final phased implementation plan. This replaces the previous access blocker. The audit is not a certification that every recommendation is implemented.

## Extraction invariant

For statements requiring interpretation, AI reads the source and supplies the
transaction fields, not a hardcoded bank template, arithmetic-derived debit or
credit, balance-chain gate, or reconciliation percentage. Explicitly structured financial formats decode supplied fields; generic CSV/XLS/XLSX now use raw record/cell transport plus AI interpretation in the working draft. Legacy local financial interpretation remains available only to old direct parser fixtures, not the live generic upload path. A balance inconsistency in the AI document/checkpoint path is diagnostic only: it cannot stop statement extraction, silently rewrite source fields, or force a review task. Incomplete or uncertain source information is retained for
review, including manual completion without a running-balance or date-order
test. Schema, ownership, source integrity, explicit confirmation and normal
financial/accounting safeguards remain necessary. Exact arithmetic in reports,
bill allocations, explicit linked-account review, and exports is downstream of
extraction; it does not determine whether a statement is accepted.

## Integrated and extended

- AI vision checkpoints, contextual enrichment and summary, source review,
  account/workspace navigation, uploads, Personal commitments and assistant,
  CA ledgers, mapping, client settings/CoA, books/tally/reports, conversion landing
  pages, structured SEO and legal indexing foundations from the previous PRs.
- Multiple/partial invoice-payment allocations with exact currency values,
  transaction/invoice allocation limits, client-scope permissions, atomic
  reconciliation updates, removal, and multi-bill Tally XML and XLSX exports.
- Durable statement Tally export jobs through the existing queue, immutable
  scoped snapshots, retry-safe generation, terminal validation, private
  downloads, retention and access rechecks.
- Client-scoped CA cash movement report and invoice aging, with CSV export.
- Evidence-supported transfer suggestions across assigned personal accounts,
  ambiguity abstention and explicit confirmation; equal values/dates alone
  never link transactions or exclude spending.
- Forward migration and synthetic regression coverage. Historical canonical
  migrations are not rewritten.

## Further audit implementation
- Distinguished fiscal-year scope coverage from page-checkpoint coverage through module names and contracts.
- Exported normal XLSX transaction workbooks with a per-currency Summary sheet; queued and synchronous paths keep the existing seven transaction columns. Tally XLSX includes a reconciliation summary by voucher type. Totals are post-extraction and preserve exact decimal strings where necessary.
- Added account-directory and account-detail statement coverage across completed labelled/confirmed periods, missing completed fiscal months, unknown periods and dated source-labelled balances; no inferred running balance or cross-currency sums.
- Split public and authenticated route groups; shared tokens/base, scoped public CSS and scoped workspace shell CSS replace the old 33 global files. Preserve tested accessibility/mobile rules and security policy; raw public stylesheet is 111 KB (gzip about 20 KB), plus component modules, so the requested 50 KB raw budget and full visual parity are not yet proven.
- Added a canonical /converters directory, 21 bank/output guide routes, individually sourced official bank guidance, unique URLs, JSON-LD, related links and interactive **fictional** output examples. Expanded the six solution articles with format-specific examples, source-review guidance and FAQs; added two researched product comparison guides and two Tally import/troubleshooting guides with official links. No real bank statement upload, external publishing, or universal supported-layout claim.

## Remaining audit and production gates
- **Phase 0–1:** Generic tables now have an AI extraction path in the draft, and two separate native worker topics with authorized pre-lease relay of old deliveries. Deployment-specific queue delivery and real model interpretation have not been exercised. Structured exchange formats remain deterministic structural decoding by design; XLS/XLSX container limitations (one visible sheet, no formulas/macros/hidden data) still apply, separate from financial extraction. Grid chunks are bounded by file/processing capacity; they are not physical page or row references.
- **Phase 3–4:** Optional separate Tally ledger master mode, account assignment suggestions, net-worth indicators, additional Personal report drilldown, budget-template UX, wider personal multi-sheet/PDF report pack, CA sync status/crop and keyboard source review. Real TallyPrime acceptance is essential.
- **Phase 5:** Complete visual regression on desktop/mobile, further CSS budget and unnecessary override cleanup, context bar and retired route/legal consolidation while preserving tested policy URLs and obligations.
- **Phase 6:** Further expand bank-specific editorial pages if needed and validate editorial accuracy before publication. The six rendered solution guides independently measured 1,460–1,515 words each, within the requested 1,200–1,800 range. Public caching requires safe CSP design (never cache nonce-bearing HTML with reused nonce). The anonymous one-file/five-page actual upload is not present; synthetic demo is not live AI. Do not expose an unauthenticated financial-document processing endpoint without tested privacy, abuse, retention and capacity protections. Search Console, verified brand profiles and authentic external reviews/backlinks require verified external access.
- **Phase 7:** Full canonical migration replay against a disposable equivalent database, licensed isolated TallyPrime company import, signed-in isolated synthetic E2E and mobile/browser visual tests. No production migration, merge or deployment until gates are resolved.

## Latest local verification
The complete production build and prebuild regression chain, migration-integrity,
request-boundary, India-policy and database fixture suites passed. Lint reported
zero errors and nine existing warnings. In a credential-free design-only preview,
42 public sitemap routes (excluding authenticated support) returned 200 with the
correct canonical URL, H1, nonce CSP and no-store. All six article length checks
passed. Chromium, Docker and Supabase/Postgres executables were unavailable in
this environment; HTML/API contracts do not substitute for visual, signed-in or
full canonical migration replay.

No real statements, customer data or paid provider calls are needed for these synthetic tests.


## Follow-up implementation — remaining processing and reporting items
- Generic CSV and Excel no longer enter the local layout/amount interpreter on the deployed-path code. A credential-free bounded Pyodide container decoder emits original CSV record text or workbook cell values; AI chooses the schema, debit/credit, dates, amounts, currency and narration. Chunk context is non-owning, encrypted checkpoints retain uncertain rows and duplicates, and optional mismatching balances cannot block ledger finalization. Explicitly structured OFX/QFX/camt.053/MT940 remain structural local reads. Existing spreadsheet restrictions are file-container safety constraints, not a ledger reconciliation test.
- Added a separate exact spreadsheet AI processing notice, selected by MIME and checked before download and immediately before each model request. The prepare RPC records the grid and base notice only after the established authenticated upload transaction. Old local-only acknowledgment cannot authorize sending spreadsheet cells to the extraction service. The public Privacy Policy and subprocessors disclosure match the added scope. Existing optional expanded enrichment preference remains separate.
- Dedicated standard and priority native queue topics and each Vercel-signed callback; routing uses authorized source MIME and server-verified entitlement. Older messages on the visual topics relay before claiming a lease or reading bytes, with an idempotency key derived from the dispatch token. Build manifests: 638 files in each visual callback with zero Pyodide/native files; 697 in each native callback, including 15 Pyodide and 41 native assets.
- Added Personal merchant/category spending drill-down, with 50-row pages, signed refund adjustments matching the source account/date, exact decimal totals, original statement links, owner/account/currency and advanced-plan gates. Only ranking ordinals are placed in URLs (no private counterparty name).
- Added monthly CA bank-activity transaction drilldown using the same completed-document, period, client and currency filters, manager/plan checks and invoker RLS as the aggregate report. Exact gross totals, review flags, 50-row pages and source-statement links are retained.
- Source review and statement details distinguish the spreadsheet chunk and extracted row from PDF page references. Removed three exact duplicate CSS rules without rearranging the cascade.
- New synthetic tests exercise multiline CSV source fidelity, XLSX cells, complete bounded chunk transport, no client-side financial interpretation, null model fields and inconsistent balances, independent consent and provider readiness, separate queue lanes, fenced persistence, account/date/currency-scoped refund drilldown and tenant/plan boundaries.

Still gated: a functional browser binary, fully replayed Supabase database, isolated authenticated acceptance, licensed TallyPrime test-company import, actual anonymous conversion preview with capacity and privacy protections, further report/CA functionality, raw CSS target and visual regression, external SEO and Search Console. Do not merge until verified. This is not a live AI provider test or a production rollout.

## UI/workbench continuation

- Statement-level review now shows selected-row source evidence to the left of the ledger at desktop widths; a bounded stacked source pane is used at narrower widths. Row focus, Up/Down/Home/End, Enter and native Tab editing preserve table semantics, original narration and read-only access. Explicit selected-visible-row category application and confirmation re-use the authorized transaction PATCH; no financial fields are changed and filtered-out selections are not silently edited.
- Successful processing still deletes the original according to retention policy. For PDF/JPEG/PNG statements with an original hash, the reviewer may select the exact local original to compare evidence in the browser. A SHA-256 identity check and byte/container bounds only associate the local file with the existing statement; they are NOT extraction checks. No source bytes are posted or persisted by this UI, and object URLs are revoked on removal, navigation or session termination. Browser PDF rendering remains subject to the browser's sandbox/viewer; the verified local copy can be opened separately.
- Personal upload drawer and standalone personal upload honor the active, verified destination account; unavailable destinations are explicitly indicated, and embedded drawers do not inherit an unrelated resume ID. CA client and workspace scoping remain unchanged.
- Removed redundant non-detail workspace breadcrumbs and loading bars; detail breadcrumbs remain visible and preserve CA client/workspace. Shared date/currency filters survive switching analytics/report workbenches. Financial-report date submissions and fiscal-year links keep the Reports tab and label the report as workspace-wide rather than implying an account filter. EULA is now a permanent redirect to the existing Terms licence section, not a separately compiled page. CA compatibility routes and policy receipt, cookie and subprocessor obligations are retained rather than removing working or legal behavior.
- Pricing-only CSS (26,379 bytes) is loaded from its route layout, leaving shared public CSS at 85,139 bytes raw / approximately 16.4 KB gzip (previously 111,518 raw). All moved selector branches are scoped to the pricing component. This reduces the common public asset; the 50 KB raw target and actual rendered visual parity are still not proven.
- Budget template preview/application and net-worth planning are already present in the existing draft; do not duplicate them. Anonymous conversion remains the fictional preview until a real, abuse-resistant, privacy-preserving capacity and consent design can be verified. No real documents, live model request, paid calls, external SEO publication, production migration or deployment were performed for these changes.

- Applied the same persistent source pane and keyboard evidence navigation to the CA review queue itself, not just individual statement pages. The selected transaction remains within the loaded, authorized queue and current filter, and source requests retain their CA workspace ID. Client ledger assignment is unchanged; use the statement detail for local-original comparison after source deletion.

## Route and stylesheet consolidation — latest continuation

- Removed 21 duplicate or retired actual page files from the 67-file baseline (46 remain). Six primary workbench destinations in each workspace now own the functionality; 16 exact old workspace URLs redirect to the matching tab, preserving scope and relevant query parameters. Statement detail, account detail, client portal, authenticated policy receipts, sign-in/recovery, restricted administration and distinct public search/guide pages are retained. A literal 24-page count is not achieved and must not be reached by deleting working features or obligations.
- Account and practice billing usage/history and plan comparison now share the corresponding Settings workbench. Preserve the former manager/owner/server gates, plan-readiness and checkout restrictions. Authenticated Personal support and old CA support routes now use Settings; the public help route remains available without authentication.
- The original Cookie Policy and Service providers notices are embedded at stable Privacy anchors, with their complete disclosure content and independent version dates. Old legal URLs remain permanent aliases. Retired invitation/request human pages no longer compile; legacy invitation secrets and unrelated query parameters are stripped before auth redirection. Machine/API routes remain independent.
- The persistent workspace switcher opens a native accessible dialog for practice creation using the existing authorized endpoint and unchanged server checks. Returning to the workspace entry route uses the last browser-session selection only after current server membership is verified; explicit workspace choice, revoked membership, errors and missing membership fall back to the chooser. Session preference and client selection are cleared on sign-out/account transition and disclosed in the cookie section.
- The shared public stylesheet is now 40,461 bytes raw (9,778 gzip in local measurement), down from 85,139 bytes raw. Moved remaining route-specific pricing and legal/table selector branches to route-local CSS; removed private-only public-scoped selectors. The shared public CSS budget is enforced below 50,000 bytes. Accessibility reduced-motion overrides remain intentionally important; the authenticated shell, total CSS on individual pages and visual equivalence are separate outstanding optimization/verification work.
- Synthetic route-contract tests enforce canonical views and compatibility; the production-build runtime script `node scripts/check-workbench-redirects.mjs` checks eight redirect/auth/privacy cases including contradictory tab parameters, selected scope, token stripping, and actual rendered disclosures. The production build, typecheck and five-response rendered CSP test passed. No live accounts, financial files, payment, model request or production mutation was used.

Outstanding: actual anonymous AI conversion with adequate abuse/privacy protection and verified capacity, remaining advanced accounting/reporting acceptance (including live TallyPrime import/re-import), full migration replay and authenticated/live model & queue acceptance, desktop/mobile visual testing and broader CSS cleanup, verified external SEO/Search Console. Chromium launchers and Playwright bindings are present locally, but neither has a browser executable; this prevents actual visual tests. Continue with synthetic fixtures and retain the release gate.

## Resumed checkpoint — personal financial review pack

The remote PR #304 head was actually `6c1bf0418680a66a1643e10ca2f90166bd7f7ea5`, newer than the recovered conversation checkpoint `5907e271`. Its checked-in tree `9ce52c10d45cc2f2f0dc83dade0949ff76df4a87` was reconstructed exactly before further edits. The previous 67-to-46 page and 40,461-byte shared public CSS improvements are retained; no extraction path or production configuration was changed.

- Personal Financial Reports now reuse a shared server-side report loader for cash flow, category and merchant rankings, monthly movement, budget versus actual, estimated subscription commitments, account balances, current FY coverage, and workspace source quality. Currency, date scope and plan gates are respected. Current-month budget/renewal and current-FY/account observations are explicitly distinguished from historical cash-flow range; no cross-currency totals, inferred balances or guessed missing values.
- Authenticated, advanced-report **and** XLSX-plan-gated report endpoint charges the existing export quota, ignores caller-supplied workspace identifiers, uses owner-scoped RLS reads, and returns a private no-store nine-sheet XLSX. Source cells exceeding Excel precision remain exact strings; ordinary financial amounts are actual numeric cells, and formula-looking input is literal. Report export never substitutes the seven-column raw transaction export.
- On-screen report now exposes the same sections and a scoped download (abort on scope change) and a print/save-PDF action with separate print styles restoring mobile table headings. Browser PDF pagination/visual appearance has not been verified.
- Repair the two non-prebuild pricing regressions against the already-implemented Workspace type selector, settings billing route, and stricter CA-only pack visibility; neither checkout nor provider eligibility changed.
- Verified synthetic report/workbook archive and route tests (auth, dual entitlement, quota, scope, invalid dates, numeric precision, currency/availability, commitment calculations), existing dated-report and specialist UI contracts, both pricing/layout regressions, full prebuild chain, production Next build and TypeScript, and lint (0 errors / 9 existing warnings). The local database preparation recipe assembled all 236 migrations. Actual full replay requires disposable Supabase/PostgreSQL, still absent; local Chromium wrapper has no executable. No production DB, real statements, live providers, payments, deploy or merge.
- Remaining: privacy- and capacity-protected actual anonymous conversion; optional ledger-master export and actual isolated TallyPrime import/re-import; comprehensive browser/print/mobile and authenticated isolated acceptance including real AI/queue; full canonical migration replay; wider app-shell visual polish and external Search Console/verified SEO work. Do not mark the draft release-ready until these gates are verified.

## Resumed checkpoint — optional Tally ledger masters

- Statement preview now identifies missing, statement-referenced ledger names against the selected client's saved Chart of Accounts. The exact saved company, bank and suspense ledgers must match; both base ledgers must exist in the chart. Case-insensitive existing names, case-conflicting candidates, bank/suspense, Contra and linked-bill ledgers are excluded. This is not automatic mapping or a guessed group.
- The manager explicitly chooses each ledger (default: do not create) and an existing chart parent group, then separately confirms master generation. The authenticated, plan-, client-, completed-document- and quota-scoped server recomputes the candidate set before returning a private no-store All Masters XML with Create actions only. Nothing is imported or altered automatically; no opening balances or vouchers are emitted. Only document/client/count audit metadata is recorded, never the selected ledger names.
- The existing voucher readiness, exact saved ledger matches, queue, retry and private-download safeguards remain intact. The UI instructs operators to import into a disposable test company, ignore duplicates, verify the result and refresh the chart before queuing vouchers. This follows the separate master/transaction import workflow documented in Tally Help; actual TallyPrime acceptance and duplicate handling have not been exercised.
- Synthetic XML parsing and route tests cover literal escaped names, group allow-list, duplicate/missing/linked-bill/Contra edge cases, manager/plan/tenant/document/quota gates, confirmation, no mixed voucher request, audited private output and no voucher queue bypass. The existing Tally XML and durable voucher queue contracts remain applicable.
