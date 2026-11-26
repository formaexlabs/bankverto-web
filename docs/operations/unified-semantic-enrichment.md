# Unified semantic enrichment

This branch unifies description and category suggestions for opt-in uploads in both Personal Finance and CA workspaces. It never changes dates, values, balances or original narration, and does not overwrite manually curated descriptions, merchants or categories. AI labels are suggestions, not independently verified accounting facts. CA category reviews remain required.

## Consent and release gate

The production application code is deployed dormant. Database installation is split into two forward migrations: `*_semantic_enrichment_foundation.sql` creates only two RLS-enabled, service-role-only bookkeeping tables and six service-role-only routines. It changes no existing consent records, upload RPC, or transaction triggers. The later `*_enable_unified_semantic_enrichment.sql` installs the new upload consent version, authenticated status/recovery RPCs and transaction wake trigger. **Do not apply that second migration or enable the Vercel settings until an authorized representative completes account-specific processor review.** Production foundation `20261126092335_semantic_enrichment_foundation` was applied and verified on 26 November 2026: both tables empty, both RLS enabled, no anon/authenticated table permissions or worker RPC execution, six service-role routines available, original consent constraint/upload RPC and transaction trigger count unchanged. The operator subsequently reported that both production Cloudflare accounts were reviewed and approved by an authorized representative of Formaexlabs. This is operator-reported private approval, not independent verification of account identifiers or contracts; no representative details are published. Activation migration `20261126094358_enable_unified_semantic_enrichment` was then applied on 26 November 2026. The post-migration database check confirmed the original notices plus the new reserved version, restricted status/recovery RPCs, the wake trigger, two protected tables, and zero expanded consents, dispatches or attempts. The production-only application switches are configured separately. No historical reprocessing is initiated. No historical records are opted in by either migration.

Do not set `BANKVERTO_UNIFIED_SEMANTIC_ENRICHMENT=1` until the pending migration, application build, privacy/processor review and authenticated workspace acceptance pass. The shared upload interface exposes a separate unchecked opt-in only when both the server switch and reserved `2026-11-25-unified-semantic-1` notice identifier are configured. The upload transaction records both notices and a durable dispatch row atomically. Ordinary uploads retain the legacy path. Redaction is minimization, not anonymization: names and addresses may survive. No historical statements are opted in or sent automatically.

## Matching, recovery and dispatch

- The matching query spans the entire verified statement, including across batch boundaries. Only explicit unique references, exact nonzero decimal magnitude, known matching currency, opposite directions and distinct unambiguous sequences qualify. A match is a **possible adjustment**, not a booked accounting relationship. Only a boolean hint reaches the local classifier; reference, amount, currency and counterpart sequence are not sent to Qwen. Matched rows get a neutral, source-grounded title locally; no auto-category or financial link is created. The internal attempt retains the matched sequence for traceability.
- The queue payload is just document ID and generation ID. The service-only database claim/save functions verify the running generation, source hash, completion, review locks and both notices. The worker rechecks consent before claim, before inference and before save. All claims are durable. Stale/duplicated deliveries cannot claim or save. A timed-out or ambiguous provider attempt is never automatically repeated.
- A completed traversal can reopen when a newly verified source-review row is inserted. Previously attempted sequences remain fenced. An interrupted state cannot be silently reopened by new rows.
- Each delivery permits at most two batches of up to 20 rows, with an overall 260-second budget and a 110-second per-inference timeout. A minimum 125-second remaining window is required before each claim. This respects the configured 300-second Vercel invocation and visibility limits. Actual managed queue delivery/redelivery and integrated delivery against an isolated real Supabase backend were later verified; see PR #290 for evidence.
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

Local PGlite integration exercises the actual draft migration against shared finalization/review fixtures, including both workspace types, exact high-precision amounts, cross-batch matching and rejection of ambiguous matches, consent, permissions, expiry/fencing, interrupted recovery and new source rows. Queue and recovery handler contract tests use mocked platform/session boundaries. The later real protected Preview managed queue delivery, isolated authenticated browser upload/recovery/review/export in both workspaces, and disposable database replay passed; see PR #290 for detailed evidence. Production migrations were subsequently applied as recorded above. No historical re-enrichment is requested or performed.

## Balance evidence follow-up — 26 November 2026

A native import parsed the statement-level balances in OFX/QFX, CAMT.053 and MT940 but discarded them at the worker boundary. The new forward migration adds a service-only wrapper around the existing fenced native finalizer. It preserves native source balances and their currency atomically, validates both printed endpoints against exact signed totals when both exist, and replaces only the previous balance metadata. It does not rewrite historical records. An OFX ledger balance is accepted as a period-end figure only when its as-of date matches the exported transaction period.

The visual prompt explicitly requests statement-period endpoints and per-row post-transaction balances, including zero/negative figures and summary-only pages. Response normalization accepts exact equivalent balance aliases; malformed optional endpoint labels are omitted rather than destroying otherwise valid transaction extraction. No extra external request is needed.

The shared Personal Finance/CA statement balance card distinguishes bank-source values, AI-read labels and advisory calculations. The authenticated, SECURITY INVOKER read-only balance RPC uses document and transaction RLS, a single consistent query snapshot, exact four-decimal arithmetic, full recorded sequence, currency and available anchors. It covers up to 100,000 native records; missing running balances or a single transaction no longer automatically suppress the calculation. It refuses conflicting anchors, ambiguous order, mixed/unknown currency, pending source reviews and incomplete sequences. One source endpoint plus the recorded net movement can yield the other as an advisory only. No balance is invented from net movement alone. The old bounded read path is used only when the RPC does not yet exist or legacy nested metadata needs compatibility. Calculated results do not set statement coverage verification flags.

Deployment ordering: apply the reviewed new balance-evidence migration before the native-worker code requiring its RPC. No existing applied migration is modified. Local tests cover native parser metadata, exact atomic persistence and rollback, authenticated RLS-scoped computation, >10,000 rows, both workspace types' shared display, and the model response contract. Production migration, actual provider OCR acceptance, protected managed queue and full signed-in staging flows remain release gates.
