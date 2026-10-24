# Launch acceptance — 24 October 2026

## Release decision

A blanket “every feature works perfectly” sign-off is **not established**. Keep the existing limited-beta boundary until the outstanding live gates below have evidence. A passing automated suite, empty error window or owner session does not certify every bank, paid role, device, payment lifecycle or load level.

This pass keeps the feature freeze. No application source, schema, subscription, entitlement or financial transaction was changed. One optional AI question was submitted in the empty owner workspace. Database role tests ran in read-only transactions and rolled back. Production sources and recoverable failures were preserved.

## Production baseline

- Web: main `41764e63fca2cf018edce3e485845ba5558bb64e`, deployment `dpl_J3UEqfqqaJTmsRi5aVm2VLLo69Pp` READY; PR 165.
- Processing: main `606a267d6f5eb94d682858cb921f7549c47b8d0f`, deployment `dpl_Bpq364M27zJr5Sdp9ZJxRe78ecpN` READY; API 0.12.45, native-import release PR 116.
- Current source inventory: 56 page files, including retained redirect routes. This is route accounting, not 56 successful end-to-end feature tests.
- Both production error/fatal runtime-log searches returned no matching groups in the inspected 30-minute window. The requested 24-hour view exceeded current retention and was not available; no longer observation is claimed.

## Fresh evidence in this pass

| Check | Observed result | Scope |
| --- | --- | --- |
| Ordinary authenticated database access | Non-admin role confirmed; its own workspace visible and 13 own transactions readable; another existing workspace invisible and membership check false | Real production RLS/helper checks in a read-only transaction, not an independent client browser session |
| Anonymous database access | No SELECT privilege on transactions, documents, jobs or workspaces | Actual `anon` role in a read-only transaction |
| Exposed table protection | 50 public tables have RLS; zero exposed readable public tables without RLS | Catalog check; not a full penetration test |
| Queue/job consistency | Seven completed and two historical failed jobs; no active or stale nonterminal jobs; no completed job with progress other than 100; no cross-workspace job/document link | Point-in-time invariant check, not a new queue/load execution |
| Successful-source deletion | No object remained joined to a completed document's source path | Source bytes were not inspected; recovery inputs were preserved |
| Scheduled exports | No enabled schedules | Existing completed Cron/queue acceptance remains retained; no unattended calendar observation |
| Optional Money Assistant | A real AI answer correctly reported no transactions/spending in the empty workspace and displayed its date scope | Owner entitlement; one synthetic question, no populated financial corpus |
| Browser console | No warning/error entries returned for the inspected session | Short scoped observation |
| Fresh browser fixture | Transfer from ChatGPT was rejected by the browser security gate before download | Not an application upload failure or a passed upload; no alternate route was used to bypass the block |

The owner selected providing a fixture already stored on their computer. The existing production upload chooser is left ready for that selection. No upload or processing acceptance is inferred before a selected file, queued job, persisted rows and reconciliation are observed.

## Feature coverage and retained evidence

| Feature family | Accepted evidence retained | Remaining positive/live scope |
| --- | --- | --- |
| Public pages and navigation | PR 165 full web prebuild/build; six policy/contact pages at 320/390/768/1440px, index anchors, footer disclosures and centred brand | Full assistive-technology/manual accessibility session |
| Authentication, sessions and policy gates | Existing auth/routing/email-confirmation regressions, required-field/show-hide/anonymous recovery UI; current policy/version contracts | Controlled delivered signup/confirmation/resend/recovery email after owned sender/SMTP configuration; final account/agreement/password steps belong to the user |
| Personal/CA workspace selection and navigation | Recent live CA Overview/Clients/Review/Statements/Upload with preserved scope; phone menu/Escape; rendered Upload regression on 14 CA routes | Independent ordinary client-role browser flow; owner override is not a purchased role |
| Upload, native imports and source recovery | Current release: 779 backend checks and 51 native-worker acceptance checks recorded with processing PR 116; frontend MIME/API/database boundaries and full prebuild | Fresh browser transfer/queue/persistence/export flow; independently labelled real bank files across the advertised format families |
| OCR and Qwen enrichment | Prior complete Capital One dual-workspace acceptance; incomplete/contradictory sources fail explicitly; deterministic long-statement/checkpoint regressions | Real long Qwen statement reconciliation, difficult original corpus, realistic sustained two-lane/provider-capacity acceptance |
| Review, search, categories and financial accounts | Existing transaction-edit, exact-decimal/currency, account lifecycle, review-lock/split and ownership regressions; prior synthetic UI observations in route matrix | Every role/state/control combination is not certified |
| Analytics, reports, budgets, recurring insights | Current release regression suite plus prior exact-currency/date-validation and synthetic budget/report UI receipts | Broad independent expected-value corpus and ordinary purchased-role UI |
| Money Assistant | Existing consent/date/rate/financial-response contracts; fresh real AI empty-workspace answer | Populated/ambiguous question corpus, adversarial prompts and ordinary plan variants |
| CA clients, rules, invoices, mappings and reconciliation | Current role/isolation/lifecycle regressions and prior synthetic rule/invoice/reconciliation observations | Purchased CA roles, independent client portal and all workflow combinations |
| Manual and scheduled exports | Excel archive/Unicode/exact-amount/XML contracts; prior 14-row real Cron/queue JSON generation and idempotent repeat trigger | Browser file delivery/content round trip; native Excel repair-prompt observation remains an accepted deferral |
| Tally XML | Independent XML parser and exact-balanced voucher contract | First import/re-import still unverified; experimental, disposable test companies only |
| Billing and purchases | Prior Personal Plus live activation/cancellation request, isolated non-admin Test Mode capture/refund and provider settlement receipts; current atomic webhook/credit/price regressions | CA subscription/PAYG provider lifecycle, live refund, actual renewal and terminal cancellation; no new payment/refund was initiated here |
| International charging | Source currency parsing and configured-price/provider-plan validation regressions | Disabled pending merchant activation and approved prices/plans; not represented as enabled or verified |
| Help, privacy requests and admin inbox | Existing idempotent receipt, timeout and participant-scope regressions; prior same-owner reply/follow-up/status/close acceptance | Independent requester/operator interaction and actual email delivery |
| Admin, access and operational cleanup | Sole-owner and request-boundary regressions; reviewed 58 authenticated definer entry points; fresh live ordinary/anonymous access checks and source-deletion invariant | Full operator/session/MFA/incident/provider-log evidence; broad administrator access remains intentional and is not least privilege |

These rows reuse completed evidence rather than rerunning known passing upload/payment/native-export checks merely to inflate counts. The current web release suite covers billing, quotas, native imports, currencies, authorization, source retention, queue dispatch, deletion, ledger/rules, routing, support and review contracts. Automated source/mock/database fixtures are labelled separately from provider and browser observations.

## Explicit unresolved gates

1. Complete the pending local-fixture browser upload, terminal job, exact persisted records, refresh/background behavior and downloaded export checks.
2. Complete controlled sender/email acceptance after the domain/sender setup; do not claim that UI-only recovery proves email delivery.
3. Independently label and reconcile difficult/long original statements; establish realistic sustained capacity. Format-family support is not universal bank certification.
4. Exercise independent client and purchased CA/PAYG workflows. Complete remaining real provider payment lifecycle evidence through deliberate user-authorized actions.
5. Keep native Excel acceptance deferred and Tally experimental under the accepted 22 October decision until actual native observations exist.
6. Preserve separate operator/provider/hosting and international-activation decisions already documented. A software regression pass does not supply those facts or permissions.

No leak-protection/MFA purchase, new provider agreement, foreign price, artificial payment event, entitlement seeding, original-source purge or deployment cleanup was performed to manufacture a pass.

## Evidence references

- `native-export-beta-decision-2026-10-22.md`
- `native-statement-imports-2026-10-23.md`
- `launch-route-matrix-2026-10-19.md` and `launch-route-observations-2026-10-20.json`
- `pre-domain-launch-acceptance-2026-10-21.md`
- `razorpay-provider-acceptance.md`
- `database-definer-review-2026-10-19.md`
- `security-hardening-review-2026-10-20.md`
- Web PR 165 and processing PR 116 release/build receipts
