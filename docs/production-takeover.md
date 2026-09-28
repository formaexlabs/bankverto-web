# Production takeover — implementation checkpoint

This branch is in progress and is not a production-readiness certification.

Implemented: durable usage accounting, exact-decimal analytics and export snapshots, scoped billing mutations, atomic payment webhooks, processing lease fences, API and provider rate limits, signup consent, CA reference integrity, support requests, shared auth/brand/loading components, and corrected plan display.

Validated locally: production Next.js build (71 routes), TypeScript, 54 PostgreSQL/PGlite checks. The companion processing branch passes 89 Python tests with pinned dependencies, including decimal parsing, incomplete extraction rejection, lease loss, workspace rules, timeout termination, and real PDF rendering.

Deployment coordination: apply the dated takeover migrations in order before deploying the companion processing service. The web proxy requires the API rate-limit RPC. Signup requires the new consent metadata. Do not activate paid checkout until Razorpay credentials, provider plans, signatures, and real lifecycle synchronization are verified.

Remaining release work: deployed browser and responsive checks; full PRD workflow audit; broad real-statement extraction evaluation; opening/closing balance metadata; asynchronous exports beyond the explicit 25,000-row synchronous limit; billing setup failure recovery; operator identity and precise retention details for legal pages. Current tests model schema and selected live RLS policies and do not replace tests against an isolated full Supabase deployment.

Usage history for documents deleted before this migration cannot be reconstructed from the current document table. New usage survives document deletion.

Second checkpoint (2026-09-28): statement detail now uses document RLS for personal owners and assigned CA clients, includes processing resume/password states and pagination, and preserves CA navigation. CA document assignment and ledger export mappings are connected. Editable transaction rows preserve exact decimal display, surface save failures, and adapt to cards on narrow screens. The Excel writer was replaced; an archive-level test verifies exact decimals, Unicode, and formula-like text as literal strings. npm audit reports zero known vulnerabilities in the installed dependency graph. Batch worker polling terminates expired fifth attempts.

Real-file evaluation: the supplied seven-page yearly PDF extracted 129 rows (15/21/20/20/21/21/11 by page), matching an independent text-based row count. All 128 adjacent balance transitions reconciled exactly. The first row remains reviewable without an explicit opening balance. Local OpenDataLoader extraction took about 1.2 seconds on this runtime. This is one statement, not evidence of universal bank/layout coverage, and does not validate AI categorization. No private statement content is committed.
