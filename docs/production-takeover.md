# Production takeover — implementation checkpoint

This branch is in progress and is not a production-readiness certification.

Implemented: durable usage accounting, exact-decimal analytics and export snapshots, scoped billing mutations, atomic payment webhooks, processing lease fences, API and provider rate limits, signup consent, CA reference integrity, support requests, shared auth/brand/loading components, and corrected plan display.

Validated locally: production Next.js build (72 routes), TypeScript, 59 PostgreSQL/PGlite checks. The companion processing branch passes 106 Python tests with pinned dependencies, including decimal parsing, incomplete extraction rejection, lease loss, workspace rules, timeout termination, and real PDF rendering.

Deployment coordination: apply the dated takeover migrations in order before deploying the companion processing service. The web proxy requires the API rate-limit RPC. Signup requires the new consent metadata. Do not activate paid checkout until Razorpay credentials, provider plans, signatures, and real lifecycle synchronization are verified.

Remaining release work: deployed browser and responsive checks; full PRD workflow audit; broad real-statement extraction evaluation; asynchronous exports beyond the explicit 25,000-row synchronous limit; billing setup failure recovery; operator identity and precise retention details for legal pages. Current tests model schema and selected live RLS policies and do not replace tests against an isolated full Supabase deployment.

Usage history for documents deleted before this migration cannot be reconstructed from the current document table. New usage survives document deletion.

Second checkpoint (2026-09-28): statement detail now uses document RLS for personal owners and assigned CA clients, includes processing resume/password states and pagination, and preserves CA navigation. CA document assignment and ledger export mappings are connected. Editable transaction rows preserve exact decimal display, surface save failures, and adapt to cards on narrow screens. The Excel writer was replaced; an archive-level test verifies exact decimals, Unicode, and formula-like text as literal strings. npm audit reports zero known vulnerabilities in the installed dependency graph. Batch worker polling terminates expired fifth attempts.

Real-file evaluation: the supplied seven-page yearly PDF extracted 129 rows (15/21/20/20/21/21/11 by page), matching an independent text-based row count. All 128 adjacent balance transitions reconciled exactly. The first row remains reviewable without an explicit opening balance. Local OpenDataLoader extraction took about 1.2 seconds on this runtime. This is one statement, not evidence of universal bank/layout coverage, and does not validate AI categorization. No private statement content is committed.

Third checkpoint: explicit opening/closing balance labels and totals by currency are persisted atomically with transactions and shown on statement detail. Missing source balances stay unavailable; conflicting labels and reconciliation failures flag rows for review. Chunk checkpoints retain evidence page numbers and invalidate the previous pipeline version. Ten additional Python tests cover these cases, including negative balance signs and malformed space grouping. Transaction reads cast numeric amounts/balances to text in PostgREST to preserve precision before JavaScript receives them. Fixed invitations targeting the wrong practice and an erroneous membership check that blocked invitations whenever any member existed.

Deployed checkpoint verification: both CI workflows passed at web 5c8d9aa / processing 07216a0. Browser inspection confirmed corrected homepage layout and auth brand contrast at desktop size. Authenticated flows and real mobile/tablet viewport verification remain outstanding.

Workspace selection is now resolved consistently from an explicit request first and the saved workspace second, with membership checks retained on every route. Client portal navigation hides manager-only tools, and switching practices clears stale client/request/page filters. Remaining billing integration issue identified for the final Razorpay stage: subscription creation must supply a configured total_count or end_at; incomplete created checkouts also need resume/cancellation recovery. No provider activation or payment requests were made.

Additional privilege hardening removes maintenance privileges (including TRUNCATE, which bypasses RLS) from public API roles, limits membership edits to client assignment, and validates merchant-memory category references in the database. Tests cover these alternate write paths.

Fourth checkpoint: all personal statements are reachable through searchable, paginated history; source downloads issue short-lived links after document and storage authorization. Dashboard counts reflect all statements, hidden-tab polling recovers, password entry uses the statement screen, and settings recover after network failures. Shared-document deletion requires a practice manager and checks that the database deleted a row. Queue deliveries encountering a busy lease now remain retryable rather than acknowledging work whose original worker may subsequently fail; seven new tests cover busy, terminal, and removed jobs.

Runtime work still outstanding: durable AI enrichment checkpoints/time budgets for very large datasets; the web queue callback has a 300-second execution budget and now aborts the upstream wait after 280 seconds. This preserves queue retries but does not by itself make arbitrarily long extraction/enrichment resumable within every hosting limit.
