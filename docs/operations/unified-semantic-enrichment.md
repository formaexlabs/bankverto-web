# Unified semantic enrichment (draft release)

This branch unifies description and category suggestions for opt-in uploads in both Personal Finance and CA workspaces. It never changes dates, values, balances or original narration, and does not overwrite manually curated descriptions, merchants or categories. AI labels are suggestions, not independently verified accounting facts. CA category reviews remain required.

## Consent and release gate

Do not set `BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT=1` until the pending migration, application build, privacy/processor review and authenticated workspace acceptance pass. The shared upload interface exposes a separate unchecked opt-in only when both the server switch and reserved `2026-11-25-unified-semantic-1` notice identifier are configured. The upload transaction records both notices and a durable dispatch row atomically. Ordinary uploads retain the legacy path. Redaction is minimization, not anonymization: names and addresses may survive. No historical statements are opted in or sent automatically.

## Matching, recovery and dispatch

- The matching query spans the entire verified statement, including across batch boundaries. Only explicit unique references, exact nonzero decimal magnitude, known matching currency, opposite directions and distinct unambiguous sequences qualify. A match is a **possible adjustment**, not a booked accounting relationship. Only a boolean hint reaches the local classifier; reference, amount, currency and counterpart sequence are not sent to Qwen. Matched rows get a neutral, source-grounded title locally; no auto-category or financial link is created. The internal attempt retains the matched sequence for traceability.
- The queue payload is just document ID and generation ID. The service-only database claim/save functions verify the running generation, source hash, completion, review locks and both notices. The worker rechecks consent before claim, before inference and before save. All claims are durable. Stale/duplicated deliveries cannot claim or save. A timed-out or ambiguous provider attempt is never automatically repeated.
- A completed traversal can reopen when a newly verified source-review row is inserted. Previously attempted sequences remain fenced. An interrupted state cannot be silently reopened by new rows.
- Each delivery permits at most two batches of up to 20 rows, with an overall 260-second budget and a 110-second per-inference timeout. A minimum 125-second remaining window is required before each claim. This respects the configured 300-second Vercel invocation and visibility limits. Actual queue delivery on the managed platform is still unverified.
- On interruption the consenting uploader, with current workspace/client access, may explicitly continue the untouched rows. The current recovery version, unlocked document and both notices are checked atomically. Uncertain rows are recorded as skipped with timestamp/actor and remain available for manual review. This does not repeat the uncertain request or restart extraction. Shared statement detail exposes status in both workspace families.
- Pending or expired dispatches are leased with a fresh UUID and reconciled by the existing authenticated daily cron, at most 20 per run. A lost send can be recovered after lease expiry; daily recovery is not instant. A paused ambiguous attempt requires explicit user action. `done` means eligible attempts were traversed, not every model proposal was accepted.

## Synthetic benchmark — 26 November 2026

Two actual Cloudflare Workers AI Qwen requests on the connected account. No customer data, credentials or account identifiers stored in the fixture. Timing measured around the connector's model request, not browser or production workspace latency. Production description-account equivalence was not established.

| Run | Cases | Model inputs | Correct category outcomes | Correct scored titles | Request duration | Neurons |
|---|---:|---:|---:|---:|---:|---:|
| Initial prompt/parser | 20 | 20 | 3/20 | 17/18 | 74.671 s | 552.60 |
| Revised prompt/parser | 20 | 19 | 20/20 | 18/18 | 34.474 s | 467.93 |

The initial response appended economic-kind annotations to 17 category labels, which exact matching rejected. The corrected prompt separates kind groups from literal category labels. The validator accepts only an exact catalogue label or its correctly typed annotation, retaining evidence and direction checks. The adjusted worker timeout and pre-claim budget guard account for the first live latency. The final case is a local match, not a Qwen-predicted title; one ambiguous row correctly had no proposal. This is a small targeted smoke benchmark, not a global accuracy guarantee.

Reproduce the parser-only check against the captured, sanitized model response:

```sh
node scripts/benchmark-unified-semantic.mjs --evaluate tests/fixtures/semantic-benchmark/revised.json
```

To run one live synthetic request, configure existing description credentials externally and invoke `node scripts/benchmark-unified-semantic.mjs`. Never use real statements for this benchmark.

## Acceptance status

Local PGlite integration exercises the actual draft migration against shared finalization/review fixtures, including both workspace types, exact high-precision amounts, cross-batch matching and rejection of ambiguous matches, consent, permissions, expiry/fencing, interrupted recovery and new source rows. Queue and recovery handler contract tests use mocked platform/session boundaries. Live protected preview queue delivery, authenticated browser upload/recovery/export in both workspaces, complete disposable Supabase history replay and final privacy/processor approval remain release gates. No production migration or historical re-enrichment has occurred.
