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

## Continuation — protected limited anonymous conversion and external SEO

Recovered and reassembled the exact previous remote draft tree `0513747b246350d48ce12041b0663c5f2a111c4e` (head `7b89d77e`). No production services or applied migration history changed. The new trial is **off by default and not a release approval**.

### Limited conversion trial (draft)

- Separate verification and upload documents, full navigation, verified challenge hostname/action, explicit adult/authority and processing-notice acknowledgement, short-lived HttpOnly/Secure/SameSite Strict cookie scoped to the upload path. Challenge script and frame exist only on the challenge page; no third-party connections or optional analytics on the upload page. The challenge document alone uses same-origin referrer policy so the native verification POST retains its real Origin. Cross-origin or missing origin/network identity fails closed. Disabled routes return actual HTTP 404, noindex/no-store.
- Reservation migration created by the canonical Supabase CLI. Service-role-only invoker functions and RLS-protected table store keyed network (IPv6 /64)/challenge/ticket digests, version and timestamps only. Atomic lock protects rolling 24-hour cap of ten files, one per network, two reservations per ten minutes; each reserves five pages even if abandoned, cancelled or failed. The three-minute ticket is atomically consumed before rendering. Replay/reuse denied; no quota refund, no retries. Hourly pg_cron deletion after 25 hours plus opportunistic cleanup; tests use a stubbed scheduler, not actual pg_cron. No raw IP, challenge token, name, bytes, transaction, balance, workspace or storage reference in the reservation table.
- Up to one PDF (five pages, no password) or single JPEG/PNG (3 MB request bound, underlying renderer pixel limits), only a maximum of 250 preview rows. No account/workspace creation, quota or plan bypass, persisted financial documents, stored results, resumable checkpoints, queue work, automatic categorization or export. Existing AI model receives rendered pages and available embedded text using its real extraction prompt and protocol; one call per page to a separately configured vision account, no fallback or retry, no arithmetic extraction or balance-chain rejection. Null fields remain null; model rows must be checked against source. No full signed-in change. HMAC key, secret and AI credentials remain server-only. All responses private and errors generic.
- Acceptance requires actual Vercel trusted-header behavior with Cloudflare proxy; Turnstile widget and no pre-clearance; confirmed dedicated AI account capacity, actual processor privacy/retention arrangements and applicable eligibility requirements. An age declaration is not proof of age. Use synthetic or redacted adult-authorized examples only; no real customer documents. Keep `BANKVERTO_ANONYMOUS_PREVIEW_ENABLED=0` until all these are actually verified. `.env.example` documents separate keys and explicit scope/capacity approvals, not a compliance certification.
- Synthetic route, PostgreSQL/PGlite migration/ACL/retention, and integrated fixture verified: actual 5-page PDF rendering; real Workers AI request builder and decoder with simulated responses; database reservation consumed once; null amount and inconsistent balance preserved; 6-page PDF rejected before provider; no persistence of financial content; no provider network calls. Existing full prebuild ran through lint, zero errors / nine prior warnings. Final production build and disabled-route smoke test: four exact 404 responses, noindex/no-store, referrer split, no challenge CSP, 43 unique canonical sitemap URLs.
- Docker/service start still failed (`LocalDbRunningError: failed to inspect service`). Local preparation assembled 237 files including the new migration. Connected Supabase list has only the live Bankverto project and a separate unrelated ERP project; neither is a disposable Bankverto environment. Do not replay on either. Functional local Chromium and licensed isolated TallyPrime still unavailable; actual signed-in/queue, live provider, trial widget, PDF print and import/re-import acceptance are not claimed.

### External SEO baseline (read-only, 27 November 2026)

Verified the existing Bankverto domain property directly in Search Console. Sitemap `https://bankverto.com/sitemap.xml` submitted 22 Nov, read 25 Nov, Success / 19 discovered pages. Indexing: 8 indexed, 16 not indexed (3 redirects, 7 crawled currently not indexed, 6 discovered currently not indexed). Crawled examples included the image/PDF/Tally/native converter guides, subscription tracker, AI money assistant and one font asset. Core Web Vitals has insufficient field data; HTTPS report shows 6 HTTPS / 0 non-HTTPS; 3 valid breadcrumbs / 0 invalid. Report period 3–25 November shows 1 click, 21 impressions, 4.8% CTR, average position 13.3. Observed queries include Tally XML, bank-statement converter and QFX/CSV. These are historical measurements of the currently deployed site, not forecasts or evidence that draft content is indexed.
- Live desktop DOM check at 1536 px and mobile screenshot/DOM check at 390 px: homepage canonical resolves to owned domain, no document horizontal overflow on tested mobile viewport; reset viewport. Production headline differed from the draft, so this is a baseline only.
- After a verified release, check all 43 published sitemap URLs and their actual canonical/indexability, then inspect prominent non-indexed feature URLs; avoid requesting indexing for redirects or fonts. Track real impressions and clicks over time; do not fabricate backlinks, customer reviews, rankings, or field performance. Do not submit or validate unpublished URLs. Search Console read access is verified; draft indexing and external authentic citations/backlinks not yet established.

## SEO continuation — 27 November 2026

### Delivered
- Kept the AI-first reading and source-review contract unchanged. Added distinct
  editorial review scenarios to all 21 bank/output pages (19 banks), with
  additional official HDFC and SBI guidance. The scenarios explicitly use
  hypothetical records; they do not assert tested bank layout compatibility,
  infer fields from balances, or guess bank PDF password rules. Prior verified
  bank-download sources are retained.
- Expanded each Personal Finance subtopic to six workflow sections, a labelled
  fictional example table, five practical FAQs and task-specific canonical
  cross-links. Added visible plan-selection guidance on Pricing that remains
  meaningful even if the live catalog is unavailable; no prices, entitlements
  or payment eligibility are fabricated or changed.
- Added nonce-protected breadcrumb markup for Pricing, Converters and both
  Personal Finance topics; aligned the homepage title/description, verified
  512px brand logo and real plan-enabled Tally feature in the entity graph.
  Linked the canonical Privacy sections directly rather than linking through
  their redirects. Preserved old policy URLs as permanent redirects.
- Font binaries now return an HTTP X-Robots-Tag: noindex without blocking
  rendering in robots.txt. Do not cache HTML containing reusable CSP nonces.
  No unverified sameAs profiles or fake AggregateRating/review claims.
- New credential-free, localhost-only rendered HTML acceptance:
  `node scripts/check-public-seo.mjs` after `npm run build`. All 43 sitemap
  entries directly return 200 without noindex or robots exclusions, contain
  one H1, distinct title and description, matching canonical/OpenGraph URLs,
  and valid nonce-bound structured data where present. HTML anchor traversal
  from Home: 15 destinations in one click, 27 in two, no orphans. Both built
  font resources return 200 + noindex; four permanent redirects and private
  route headers pass. CSP no-store stays intact. Catalog is intentionally
  unavailable in this local test; this is not billing/AI/browser acceptance.
- Full prebuild regression chain passed (nine preexisting lint warnings,
  zero errors). Final optimized build and TypeScript succeeded; targeted
  SEO/legal/public-copy contracts and rendered SEO acceptance passed. The
  local Chromium launch wrapper exists but the actual executable is missing.
  No draft Vercel deployment exists. No paid services or production changes.

### Search Console and external verification
- Existing domain sitemap remains Success, 19 discovered pages, last read
  25 Nov. Index report unchanged: 8 indexed / 16 excluded, comprising
  3 redirects, 7 crawled-unindexed and 6 discovered-unindexed. The latter
  include Features, Pricing, Contact, Support, Terms and Subprocessors.
  Links report: one external backlink to the homepage (sitewiki.org);
  no internal-link data yet. This is not proof there are no internal links.
- Google URL Inspection for production `/pricing`: discovered through sitemap,
  homepage, image converter and Tally converter; not yet crawled/indexed in
  the historical report. **Live test 27 Nov 17:42:13**: smartphone Google
  inspection, crawl allowed, page fetch successful, indexing allowed,
  declared canonical `https://bankverto.com/pricing`, URL available to Google.
  Google has not yet selected an indexed canonical. This confirms the live
  URL is eligible, not that it is indexed. The draft adds breadcrumbs and
  meaningful selection guidance.
- Vercel domain configuration verified: apex verified, www verified and
  redirects to apex with permanent 308. No domain change needed. Legacy
  Vercel hostname page redirection is already in proxy; callbacks preserved.
- GSC property is already verified; no duplicate sitemap submission, index
  request, exclusion validation or removal was triggered for unpublished code.
  Once verified and released, fetch the actual production sitemap, compare the
  43 canonical entries, live-test the priority URLs, request indexing only
  for materially updated canonical URLs, and monitor coverage, clicks,
  impressions, queries, CTR and real field Core Web Vitals. Do not submit
  redirected or private URLs. Google creates sitelinks itself; neither
  JSON-LD nor sitemap submission guarantees indexing or ranking.
- Search Central references:
  https://developers.google.com/search/docs/appearance/sitelinks
  https://developers.google.com/search/docs/crawling-indexing/links-crawlable
  https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
  https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag
  https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl
  FAQs provide useful reading, not a promise of FAQ rich results (currently
  limited to authoritative health/government sites).

### Still gated
Actual isolated 237-file Supabase replay, TallyPrime test company import
and re-import, authenticated AI and queue processing, live anonymous preview
with privacy/capacity approvals, and desktop/mobile/PDF visual acceptance
are not established by these HTML or synthetic tests. Existing production
and database remain untouched. Genuine review/backlink acquisition and
verified official brand profiles remain external work; no fabricated reviews,
profiles, external publication, or deletion of a listing of unverified ownership.

## Phase 6/7 supplement — OpenSEO evaluation (27 November 2026)

The owner requested OpenSEO for later SEO phases. The candidate is the
OpenSEO suite at https://openseo.gg/ (hosted documentation at
https://openseo.so/docs/site-audits; upstream
https://github.com/duckduckdeploy/openseo). This is external QA tooling,
not a Bankverto runtime dependency. The upstream describes an MIT-licensed
self-hosted suite with 117 technical checks, Lighthouse, Search Console,
keyword/SERP/backlink research, rank tracking, and a 76-tool MCP interface.
The crawler is free of lookup credits; some search data lookups are metered.
No installation, paid lookup, OAuth grant, or account connection was made.

### Acceptance workflow

1. Retain the existing rendered-HTML checks and 43-URL draft sitemap gate.
   Capture a public-only baseline of the currently deployed canonical origin
   using the free HTML site audit (50-page initial limit, Lighthouse and JavaScript rendering disabled unless separately authorized).
2. After the approved release, repeat the same scoped crawl and export CSV or
   JSON. Compare status codes, canonical destinations, titles/descriptions,
   headings, image alt coverage, internal links, redirect chains and
   indexability. Inspect desktop/mobile Lighthouse findings by page template.
   A blocked or failed crawl is incomplete, not a pass. Do not weaken the
   production firewall or private-route protections to accommodate a crawler.
3. Compare Google Search Console's actual indexed URLs, declared/selected
   canonicals, query impressions, clicks and CTR. Use public competitor
   research and verified content gaps for the editorial roadmap. No paid
   keyword/SERP/backlink API calls or third-party access grants by default.
4. Keep the crawler strictly on public marketing, feature, guide, converter
   and legal URLs. Exclude authenticated workspace and API paths, statement
   files, upload/preview submissions and private financial data. Never expose
   credentials, customer records or document URLs to the SEO tool.
5. Record crawled URL counts, failed/blocked pages, actionable issues and
   before/after results. Fix genuine findings, rerun the same audit and keep
   GSC as the source of truth for Google's indexing. No guaranteed rankings.

Local Docker/PostgreSQL and a working Chromium executable remain unavailable
in this workspace. OpenSEO self-hosting and live Lighthouse verification are
therefore deferred, not claimed complete. The existing Phase 7 release gates
remain unchanged; no production code, database or billing changes accompany
this documentation-only checkpoint.

### OpenSEO cost clarification and public search baseline

Official https://openseo.so/docs/site-audits and /docs/billing distinguish free HTML crawling from credit-consuming Lighthouse and JavaScript rendering. Hosted Lighthouse can use up to about $0.14 per audit; JS rendering also consumes credits. Docker rendering requires a separate service key and self-hosted Lighthouse needs a DataForSEO key. Keep both disabled in the free baseline; use existing local/browser verification when available. No account or third-party credentials were connected.

Search retrieval on 27 Nov returned the legacy /bank-statement-converter listing with older cached text, while a direct web retrieval followed its redirect to the homepage (crawl dated five days earlier). This is consistent with search cache lag, not proof of current Google indexing or live HTTP status. The newer retrieved homepage title includes bank statement converter, personal finance and CA tools. The sitemap was not accessible through this search retrieval tool, so the actual sitemap check remains pending. Preserve the redirect; do not create a duplicate landing page or request indexing for it. No actual OpenSEO crawl or Lighthouse score is claimed.

## Phase 7 targeted re-verification — 27 November 2026

Fetched current draft source and test files individually and matched each Git blob hash before running them with the existing local dependencies. The current worker suite passed 44/44 tests, including mocked provider transport, distinct extraction/enrichment routing, null fields, conflicting optional balances, contextual duplicate rows, and AI-led grid interpretation. The Tally XML import contract passed XML parsing, Unicode, exact decimal accounting and review checks; the Tally queue generation contract passed real XML/XLSX generation from synthetic snapshots, invalid ledger rejection and duplicate delivery handling. The queue and provider transports are simulated; actual provider calls, Vercel delivery and TallyPrime program import/re-import were not performed. No real financial records used.

Read-only environment inventory: Bankverto Supabase is active, with no development branches; the other connected project is unrelated. No deployment for the audit draft exists. Local Docker, PostgreSQL and a functional Chromium executable remain unavailable. Do not replay against production or spend money creating infrastructure. Full database replay, actual isolated AI/queue delivery, licensed TallyPrime acceptance and draft browser visual testing remain release gates, not passed by these targeted tests.

## TallyPrime acceptance fixture preparation

Bankverto exports files; it does not connect to the Tally application or need a Tally API key. Official TallyHelp documents XML file import and Excel mapping in TallyPrime 4.0 or newer: https://help.tallysolutions.com/import-data-from-xml-or-json/ and https://help.tallysolutions.com/import-data-using-any-excel-file/.

The credential-free generator `node scripts/prepare-tally-acceptance.cjs <new-output-directory>` produces XML, XLSX and an expected-result manifest from exactly six invented rows. Strict review rejects the unmapped row; explicit suspense allowance permits it. Independently checked six unique GUIDs, three payments/two receipts/one Contra, exact balanced ledger legs, two bill references and valid two-sheet XLSX archive. This is accounting export validation, not a bank extraction math gate. Import into a disposable test company named Bankverto Synthetic QA with the listed QA ledgers and bill references configured; use separate clean copies for XML and XLSX mapping, compare Day Book and outstanding bills with the manifest, then re-import and check for duplicates and exceptions. Do not import into live company books. No actual TallyPrime import or duplicate behavior confirmed yet. Full database/real AI/queue/browser acceptance stays gated.

## OpenSEO connected baseline — 27 November 2026

Actual hosted free HTML crawl completed: 19 pages, all fetched with HTTP 200, no critical findings, 1 warning and 7 informational findings across 8 issue instances. Audit: https://app.openseo.so/p/3ddcc3fd-ec4a-4124-a489-5cd875b6b3e7/audit?auditId=e38b6a9a-dc3e-41c2-862c-37aa6bead232. No paid lookup or Lighthouse. The crawl is production, not the 43-URL draft. OpenSEO Search Console is not connected; existing independent Search Console verification remains historical.

All eight reported instances addressed in draft source: /policies already noindex/follow; homepage and CA titles previously shortened; Features and bank export titles now shortened; subscription description trimmed; both workspace mock dashboard headings changed to visually equivalent non-heading labels, so the article hierarchy no longer skips H2. Additional password-protected converter title shortened. Targeted TSX parsing, six guide title budgets including brand suffix, subscription description length, and two rendered workspace heading/FAQ tests passed. Post-release re-crawl is still required.

Connected Chrome public baseline at 375px width: homepage, Features, Personal Finance, CA Workspace and Pricing each reported document scroll width 366px and a single H1; no horizontal document overflow on these public pages. Viewport reset. The live copy differs from draft. This does not establish draft or authenticated mobile visual acceptance, TallyPrime actual import, full isolated database replay or real provider/queue delivery.

## Owner-directed test cleanup and existing production inventory

The owner explicitly declined provisioning an isolated database. No new database, preview branch or extra paid infrastructure will be created. The full fresh-database replay is deferred at the owner's direction, not reported as passed. Never replay historical migrations against production. Read-only comparison of the 228 existing production migration records with the reconstructed draft's 230 canonical migration filenames (229 at verified checkpoint e1467608 plus the single later migration) found no unexplained applied versions or name mismatches. Exactly two forward migrations remain unapplied: 20261127051340_gemini_audit_reconciliation_recurring_tally and 20261127165659_anonymous_conversion_reservations. The earlier 237-file replay assembly includes bootstrap files, not 237 canonical migrations. This comparison verifies migration history, not semantics or fresh replay. The temporary local footer, SEO, worker/export test scratch copies and synthetic Tally output were removed; repository regression tests and the fixture generator are retained. No database or customer records touched.

OpenSEO Search Console connection now verified for sc-domain:bankverto.com. Final page data for 28 Oct–24 Nov: home 1 click / 13 impressions, CA and Personal 4 and 3 impressions respectively; seven returned page rows. Query rows are incomplete owing to Google's filtering, so no invented total demand or ranking claim. URL Inspection of eight URLs: homepage, CA, Personal, PDF converter, and Tally converter submitted/indexed with matching Google canonical; Features and Pricing discovered but not indexed; retired converter remains in historical Google index from 22 Nov despite its later redirect. Do not request indexing of the retired URL. Reinspect eligible priority URLs following release. No paid lookup or new search-console permissions requested. No production release or migration performed.

## Authenticated production mobile baseline

At owner request reused the existing signed-in browser session, without uploading documents, reading financial records or changing account settings. At 375px width, /settings, /dashboard, /transactions, /analytics, /accounts and /assistant each had one H1 and document scroll width 366px; no horizontal overflow. The initial navigation timed out and then successfully recovered. Viewport reset. These are live-layout measurements only, not visual acceptance of the undeployed draft or verification of data calculations. TallyPrime is not available locally or through a connected integration; actual import and re-import remains unverified. No production data, queue work, migration or payment was initiated.
