# Production takeover — implementation checkpoint

This branch is in progress and is not a production-readiness certification.

Implemented: durable usage accounting, exact-decimal analytics and export snapshots, scoped billing mutations, atomic payment webhooks, processing lease fences, API and provider rate limits, signup consent, CA reference integrity, support requests, shared auth/brand/loading components, and corrected plan display.

Validated locally: production Next.js build (71 routes), TypeScript, 44 PostgreSQL/PGlite checks. The companion processing branch passes 88 Python tests with pinned dependencies, including decimal parsing, incomplete extraction rejection, lease loss, workspace rules, timeout termination, and real PDF rendering.

Deployment coordination: apply the dated takeover migrations in order before deploying the companion processing service. The web proxy requires the API rate-limit RPC. Signup requires the new consent metadata. Do not activate paid checkout until Razorpay credentials, provider plans, signatures, and real lifecycle synchronization are verified.

Remaining release work: deployed browser and responsive checks; full PRD workflow audit; broad real-statement extraction evaluation; opening/closing balance metadata; asynchronous exports beyond the explicit 25,000-row synchronous limit; billing setup failure recovery; dependency audit; operator identity and precise retention details for legal pages. Current tests model schema and selected live RLS policies and do not replace tests against an isolated full Supabase deployment.

Usage history for documents deleted before this migration cannot be reconstructed from the current document table. New usage survives document deletion.
