# Unified semantic enrichment

The production pipeline unifies description and category suggestions for account-opted-in uploads in both Personal Finance and CA workspaces. It never changes dates, values, balances or original narration, and does not overwrite manually curated descriptions, merchants or categories. AI labels are suggestions, not independently verified accounting facts. CA category reviews remain required.

## Consent and release gate

The foundation, activation, account-preference and compact classifier migrations have been applied. Retain the existing consent and release controls; enabling a different external processor or expanding the data scope requires separate authorized review. The current Cloudflare processor scope is unchanged. No account representative details, credentials or approval records belong in public documentation. Historical implementation and release evidence is available in the [pre-compact release](https://github.com/formaexlabs/bankverto-web/tree/fdf2a74f1cea95bc97f3d7e983fc0728ec70fd1b).

The signup legal-acceptance section offers standard processing or affirmative optional enhanced AI for future uploads (account preference `2026-11-26-account-semantic-1`) when both the server switch and reserved document notice identifier are configured. Neither signup choice is preselected. The Privacy Policy alone hosts subsequent account preference controls, including withdrawal, and both workspace settings link there. The upload interface no longer requests expanded consent. The account-consented upload RPC reads the saved preference in the same transaction as preparation and records the existing document notice and durable dispatch only for newly prepared uploads. The preference defaults off, and ordinary uploads continue without it. Existing document opt-ins retain their original evidence. Explicit withdrawal records a revocation timestamp on prior document grants, blocks pending inference and persistence, and re-enabling never reactivates revoked documents. Ordinary uploads retain the legacy path. Redaction is minimization, not anonymization: names and addresses may survive. No historical statements are opted in or sent automatically.

## Matching, recovery and dispatch

- The matching query spans the entire verified statement, including across batch boundaries. Only explicit unique references, exact nonzero decimal magnitude, known matching currency, opposite directions and distinct unambiguous sequences qualify. A match is a **possible adjustment**, not a booked accounting relationship. Only a boolean hint reaches the local classifier; reference, amount, currency and counterpart sequence are not sent to either model. Matched rows get a neutral, source-grounded title locally; no auto-category or financial link is created. The internal attempt retains the matched sequence for traceability.
- The queue payload is just document ID and generation ID. The service-only database claim/save functions verify the running generation, source hash, completion, review locks and both notices. The worker rechecks consent before claim, before inference and before save. All claims are durable. Stale/duplicated deliveries cannot claim or save. Within a claimed batch, bounded fallback can use the alternate model. Across interrupted durable claims, uncertain prior requests are never automatically repeated.
- A completed traversal can reopen when a newly verified source-review row is inserted. Previously attempted sequences remain fenced. An interrupted state cannot be silently reopened by new rows.
- Each delivery permits at most two batches of up to 20 rows, with an overall 260-second budget and a 115-second classifier budget (40 seconds per request, at most six calls). A minimum 125-second remaining window is required before each claim. This respects the configured 300-second Vercel invocation and visibility limits. Actual managed queue delivery/redelivery and integrated delivery against an isolated real Supabase backend were later verified; see PR #290 for evidence.
- On interruption the consenting uploader, with current workspace/client access, may explicitly continue the untouched rows. The current recovery version, unlocked document and both notices are checked atomically. Uncertain rows are recorded as skipped with timestamp/actor and remain available for manual review. This does not repeat the uncertain request or restart extraction. Shared statement detail exposes status in both workspace families.
- Pending or expired dispatches are leased with a fresh UUID and reconciled by the existing authenticated daily cron, at most 20 per run. A lost send can be recovered after lease expiry; daily recovery is not instant. A paused ambiguous attempt requires explicit user action. `done` means eligible attempts were traversed, not every model proposal was accepted.

## Compact classifier and cache

- Primary: `@cf/google/gemma-4-26b-a4b-it`. Fallback: `@cf/zai-org/glm-4.7-flash`. JSON-object responses, no reasoning or provider-side storage requested.
- Input rows are normalized, minimized and grouped by direction plus narration signature. Output is a six-value tuple with stable category ID, title, optional counterparty, P2P flag and confidence. The catalogue has 31 entries, verified against the production system category names and kinds.
- Exact local adjustments stay local. No category is assigned to P2P or direction-incompatible proposals; unknown and low-confidence proposals remain reviewable. Financial values, original narrations and user-curated fields are never modified.
- The cache stores HMAC-scoped signatures and authenticated encrypted results across authorized documents in the same uploader/workspace/CA-client scope for at most seven days. P2P, low-confidence, transfers, adjustments and unknowns are not eligible. Reads and writes require a valid document consent and current account preference. Withdrawal purges cache entries; source deletion cascades, and daily reconciliation prunes expired entries. The cache is optional when its key or RPC is unavailable.
- The migration `20261126150048_semantic_compact_classifier_cache.sql` creates the service-role-only cache, model provenance column and revised adjustment matching. Production ACL and RLS checks passed, including denied anonymous and authenticated cache access.

## Synthetic model benchmark — 26 November 2026

Actual Cloudflare Workers AI requests used synthetic narrations only. The capture is reduced to model JSON and token/neurons usage; no credentials, account IDs, or customer records. Timing measures the connector request, not workspace latency. Production description-account equivalence has not been established.

| Run | Cases | Model inputs | Correct category outcomes | Correct scored titles | Request duration | Neurons |
|---|---:|---:|---:|---:|---:|---:|
| Gemma core | 20 | 17 | 20/20 | 18/18 | 8.956 s | 15.927 |
| Gemma refined edge | 20 | 19 | 20/20 | 17/17 | 12.508 s | 18.400 |
| GLM refined edge | 20 | 19 | 19/20 | 16/17 | 4.421 s | 15.150 |

GLM misclassified a mutual-fund SIP as a loan and the strict title scoring did not accept an equivalent bank-maintenance commission phrase. These are small targeted smoke benchmarks, not global accuracy guarantees. No real statement was sent. Opaque data and locally resolved adjustments are included as correct abstentions; not every outcome is a model prediction.

Reproduce the parser-only results:

```sh
node scripts/benchmark-unified-semantic.mjs --evaluate tests/fixtures/semantic-benchmark/gemma-core.json
BANKVERTO_BENCHMARK_EDGE=1 node scripts/benchmark-unified-semantic.mjs --evaluate tests/fixtures/semantic-benchmark/gemma-edge.json
BANKVERTO_BENCHMARK_EDGE=1 node scripts/benchmark-unified-semantic.mjs --evaluate tests/fixtures/semantic-benchmark/glm-edge.json
```

To run a live synthetic request, configure existing description credentials externally and invoke `node scripts/benchmark-unified-semantic.mjs`. Never use real statements for this benchmark.

## Acceptance status

Local PGlite integration exercises the applied migration against shared finalization/review fixtures, including both workspace types, exact high-precision amounts, cross-batch matching and rejection of ambiguous matches, consent, permissions, expiry/fencing, interrupted recovery and new source rows. Queue and recovery handler contract tests use mocked platform/session boundaries. The later real protected Preview managed queue delivery, isolated authenticated browser upload/recovery/review/export in both workspaces, and disposable database replay passed; see PR #290 for detailed evidence. Production migrations were subsequently applied as recorded above. No historical re-enrichment is requested or performed.

## Balance evidence follow-up — 26 November 2026

A native import parsed the statement-level balances in OFX/QFX, CAMT.053 and MT940 but discarded them at the worker boundary. The new forward migration adds a service-only wrapper around the existing fenced native finalizer. It preserves native source balances and their currency atomically, validates both printed endpoints against exact signed totals when both exist, and replaces only the previous balance metadata. It does not rewrite historical records. An OFX ledger balance is accepted as a period-end figure only when its as-of date matches the exported transaction period.

The visual prompt explicitly requests statement-period endpoints and per-row post-transaction balances, including zero/negative figures and summary-only pages. Response normalization accepts exact equivalent balance aliases; malformed optional endpoint labels are omitted rather than destroying otherwise valid transaction extraction. No extra external request is needed.

The shared Personal Finance/CA statement balance card distinguishes bank-source values, AI-read labels and advisory calculations. The authenticated, SECURITY INVOKER read-only balance RPC uses document and transaction RLS, a single consistent query snapshot, exact four-decimal arithmetic, full recorded sequence, currency and available anchors. It covers up to 100,000 native records; missing running balances or a single transaction no longer automatically suppress the calculation. It refuses conflicting anchors, ambiguous order, mixed/unknown currency, pending source reviews and incomplete sequences. One source endpoint plus the recorded net movement can yield the other as an advisory only. No balance is invented from net movement alone. The old bounded read path is used only when the RPC does not yet exist or legacy nested metadata needs compatibility. Calculated results do not set statement coverage verification flags.

Deployment ordering: apply the reviewed new balance-evidence migration before the native-worker code requiring its RPC. No existing applied migration is modified. Local tests cover native parser metadata, exact atomic persistence and rollback, authenticated RLS-scoped computation, >10,000 rows, both workspace types' shared display, and the model response contract. The balance migration, provider OCR benchmark and full local build were previously completed. New-model authenticated production acceptance remains a distinct test; do not infer it from the isolated suites.


## Transaction naming presentation follow-up — 26 November 2026

The shared transaction formatter now protects canonical brand spellings and acronyms (e.g. BookMyShow, CAMS and SIP), formats categorized AI titles consistently, and rejects historical review placeholders and identifier-bearing titles. Source-only display fallbacks recognize explicit compound fee abbreviations, interest and possible adjustments; they strip posting references, dates, card suffixes and gateway prefixes rather than presenting raw narration as the primary title. A truncated UPI handle can supply a strictly local, parenthesized, unverified alphabetic source hint without exposing the full handle or inventing a legal merchant name. Generic AI transfer labels must not mask explicit source-backed UPI parties. The CA review route now includes category provenance for the same presentation behavior. Regression tests cover these synthetic examples and manual-description precedence. No original narration, financial field, category-review requirement, historical consent or stored transaction is rewritten.

## UPI and endpoint reconciliation follow-up — 26 November 2026

The shared UPI structure reader handles slash/pipe/colon-delimited records, consistent explicit debit/credit markers, timestamps, truncated and complete VPAs, and payment memos before or after the VPA. It recognizes public merchant aliases, printed commercial evidence and unfamiliar commercial-shaped hints; complete VPAs, references, timestamps and numeric identifiers do not enter the optional classification request. Recognized merchants and explicit memo purposes enter the existing Gemma/GLM compact classifier; an uncertain commercial hint cannot be cached or automatically confirmed. The model still chooses the category from the existing catalogue and may abstain. A person-to-person payment without a known purpose stays reviewable. The stored original narration, financial fields, consent version, cache scope and verified source positions are unchanged. A local display hint from a VPA is not proof of the person's legal name.

Both statement workspaces use the same local display formatter and explicit same-payee category confirmation for currently visible uncategorized rows on a single statement, only when the complete payee address, flow, currency and memo purpose match. Recurrence hints are advisory only: equal INR debits on a monthly cadence may warrant purpose review. No automatic future rule or cross-client/payee propagation is introduced; existing workspace rules and explicit manual corrections remain separate.

Vision can return a distinct statement-period brought-forward candidate, excluding intermediate page carries. Only a candidate from the oldest compatible transaction page may supply a missing opening label. Conflicting endpoints rule out incompatible orderings. Every recorded running-balance anchor is evaluated using exact decimal arithmetic in both printed orders and checked against available explicit source labels. Conflicts remain visible and are never silently overwritten. Existing authoritative stored values remain separate from calculated advisory endpoints; the RLS-scoped read-only balance calculator can display a missing endpoint and corroborate an unverified label from consistent anchors without re-reading the source. This is arithmetic over the recorded ledger, not proof of complete source OCR. No database migration or historical inference is necessary for this release.

## AI-authoritative extraction and non-blocking balance evidence — 26 November 2026

Visual OCR and parsing use Gemma alone for transaction content and source labels. The worker no longer performs running-balance arithmetic or chooses an endpoint based on the order or amounts of posted rows. A model-designated period B/F is source evidence; competing labels are ambiguous, not a rejection. Optional malformed/conflicting row balances become null without losing the posted row. Source ownership, complete page checkpoint manifest, schema-safe required fields, precision and durable transaction persistence remain enforced.

Native CSV/Excel/OFX/QFX/CAMT/MT940 remain direct structured reads (not OCR). Their active import path no longer recovers direction from balance arithmetic, validates confidence by adjacent balances, or rejects non-reconciling printed endpoints. The service-only native balance wrapper stores source labels independently of totals; existing row, lease, checksum and tenant restrictions remain unmodified. Apply the forward native balance migration before releasing the worker. Balance arithmetic, including missing endpoint derivation, exists only in the read-only statement balance advisory after the ledger is saved; an inconsistent ledger cannot suppress the transaction list. No historical rows were rewritten.

The unified semantic classifier, deduplication, scoped cache, category parity and privacy notice remain independent of extraction. The narrow-consent compatibility path is retained until the optional enhanced notice is accepted. No automatic future counterparty rule, provider credentials, consent change or paid CI were added.
