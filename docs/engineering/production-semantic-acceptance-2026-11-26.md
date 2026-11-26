# Production semantic model acceptance — 26 November 2026

Reviewed production source: `3151511f61a6eb2facdb9465e170898727ee934a`. The synthetic-only probe used Vercel's production build environment and the existing benchmark command. Neither credential value was read, exported, or printed. No customer accounts, consent records, or financial records were changed.

- Normal deployed-code request path: 20/20 category outcomes; 18/18 scored titles; elapsed 6,011 ms.
- Fallback request path: simulated HTTP 429 for primary inside the one-off Node process only; actual GLM request using the production-configured description credentials: 19/20 category outcomes; 15/18 scored titles; elapsed 9,520 ms. This confirms fallback availability, not general accuracy.
- Vercel deployment: `dpl_7Fy1sxcCKc3RS6DDMKgQK3W6Qtug` (same application source, one-off build command).
- Production schema: 31 categories excluding Other; cache RLS enabled; status RPC authenticated only; mutation RPC service-only; authenticated cache reads denied.
- Existing isolated SQL and worker regression tests passed; 43 focused tests passed.
- New isolated capture-to-persistence integration: 4/4 model/workspace combinations passed. It replays sanitized actual model tuples, invokes the released classifier, durable batch orchestrator and actual SQL migration functions, verifies ownership and exclusion under synthetic authenticated database roles, preserves exact money/original narration, and verifies independent CA review flags. Test does not connect to production or create a real account.

Run in this branch: `node tests/db/transaction-review-rpc-integration.mjs`.

**Still unverified:** actual signed-in browser upload/processing/review/export on production with a properly authorized QA account. No explicitly QA-tagged production account was identified. Do not impersonate a customer or create access for an ineligible user. A provisioned adult-operated test account using synthetic fixtures is needed for that final check.
