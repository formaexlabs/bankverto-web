# Gemini audit continuation — 27 November 2026

## Source and scope

This continuation integrates draft PR #304 (109 changed files) with the deployed
AI-first statement-processing revision from PR #305 (`103c231fbccb0c9b2bdeb7c4927f96f3f9c94210`).
The reconnected browser session was successfully read from beginning to end: all nine exchanges in “Bankverto Codebase Audit & Tally Export”, including the final phased implementation plan. This replaces the previous access blocker. The audit is not a certification that every recommendation is implemented.

## Extraction invariant

For statements requiring interpretation, AI reads the source and supplies the
transaction fields, not a hardcoded bank template, arithmetic-derived debit or
credit, balance-chain gate, or reconciliation percentage. Explicitly structured financial formats decode supplied fields; generic CSV/XLS/XLSX still use the existing local interpreter. Migrating generic table interpretation to AI without a data-consent regression is still required. A balance inconsistency in the AI document/checkpoint path is diagnostic only: it cannot stop statement extraction, silently rewrite source fields, or force a review task. Existing generic native layout inference is a separate outstanding issue. Incomplete or uncertain source information is retained for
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
- **Phase 0–1:** Native worker isolation (separate queue/topic and safe in-flight drain); generic CSV/XLS/XLSX conversion to raw-grid AI interpretation with explicit updated data-processing notice, durable checkpoints, source review and native format regressions. Do not send a previously local-only document to an AI provider using its old consent. Legacy deterministic table layout paths therefore remain. Do not claim all extraction is AI-only.
- **Phase 3–4:** Optional separate Tally ledger master mode, account assignment suggestions, net-worth indicators, analytics drilldown, budget-template UX, wider personal multi-sheet/PDF report pack, CA sync status/crop and keyboard source review. Real TallyPrime acceptance is essential.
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
