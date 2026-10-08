# Bankverto implementation and release audit — 8 October 2026

Free Personal and CA workspaces are enabled. Paid checkout is unavailable: paid catalog rows are inactive and have no Razorpay plan IDs. A plan flag is not proof of a finished workflow. Pricing now makes availability explicit. Annual billing has the same workflow availability as monthly billing.

## Plan implementation

| Plan | Implemented workflows in source | Availability / outstanding work |
| --- | --- | --- |
| Personal Free | PDF/CSV/JPG/PNG imports, password-protected PDFs, extracted transaction review, merchant/category enrichment, basic dashboard, analytics, budgets, CSV/XLSX exports, basic Money Assistant | Enabled; 5 uploads / 500 pages each UTC month. Unsupported or ambiguous statements can fail or require review. |
| Personal Plus | Free workflows; financial accounts, extended analytics, advanced budgeting, subscription calendar/price-change checks, longer assistant history | Paid checkout disabled; 50 uploads / 5,000 pages. Priority queue scheduling is not implemented. |
| Personal Pro | Plus workflows; reports, cash-flow summaries, JSON export, longer assistant history | Paid checkout disabled; 250 uploads / 20,000 pages. Scheduled exports and a distinct advanced rules product are incomplete. |
| CA Free | Scoped clients/documents, source evidence, review queue, basic reconciliation, CSV/XLSX exports | Enabled; 5 uploads / 500 pages, 1 seat, 5 clients. Free CA uploads are shared across practices owned by the same account. Personal allowance is separate. |
| CA Solo | Custom merchant/category rules, ledger mapping, Tally XML export, JSON export, audit trail | Paid checkout disabled; 2,000 pages, 1 seat, 25 clients. Bulk/multi-file ingestion is not a complete advertised workflow. |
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

## Verification

- All 12 pre-existing web test suites passed, including 284 database security/entitlement checks.
- Added executable request-boundary tests cover malformed bodies, manager authorization, workspace scope and resolution ownership.
- Rendered pricing tests verify disabled checkout, current plan routing, product/workspace isolation and truthful availability.
- TypeScript and production Next.js build pass. ESLint has no errors; pre-existing warnings remain and must not be represented as a clean warning-free audit.
- Backend: 521 pytest tests pass. Real Tesseract synthetic benchmark: 10 of 11 exact recovery; the severely aliased rotated scan is rejected with `ocr_balance_mismatch`, as the benchmark requires. This is a synthetic corpus, not proof of universal bank-statement or name accuracy.
- Route/control inventory contains every current page and API route plus source controls. Static inventory does not prove every button was exercised in an authenticated browser.

## Remaining release conditions

Production readiness is not complete. An authenticated, disposable test workspace is required to run a full visual and interaction matrix for owner, manager, staff and client roles; payment tests require configured Razorpay sandbox credentials. No real user documents were uploaded, deleted or charged during this audit. The cloud browser cannot reach the local development server.

Before paid launch: configure provider plan IDs, verify webhook idempotency with sandbox events, test cancellation/refund and invoice paths, and restrict the advertised catalog to workflows actually delivered. Implement or remove unfinished advanced features.

Before making jurisdiction-specific legal promises: verify the legal operator name, postal address and registration/tax details; obtain actual provider agreements/DPA and transfer safeguards; document configured backup/log retention and breach response; set a truthful refund process, grievance contact and applicable legal review. A website policy cannot remove mandatory consumer rights or guarantee protection from lawsuits. The supplied Neue Corp font is licensed for personal use only and has not been deployed commercially.

Supabase advisors report 44 authenticated SECURITY DEFINER RPC exposure warnings (intentional RPC entry points; authorization must continue to be regression tested) and disabled leaked-password protection. The latter was not enabled because the project is constrained to the free tier. No schema/access grants were broadened for this release.

## Primary privacy references checked

- ICO, [the right to be informed](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/): purposes, retention, recipients and clear notices. Its guidance is under review following the Data (Use and Access) Act.
- MeitY, [Digital Personal Data Protection Rules 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf): staged commencement; do not assume every provision is already in force.

No legal-compliance certification is asserted.
