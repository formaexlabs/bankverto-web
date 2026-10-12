# Bankverto production verification snapshot — 12 October 2026

This is a verified technical checkpoint, **not** a certification of accuracy for all banks, a security audit opinion, compliance clearance, or approval to accept payments. No customer document, merchant identity, personal email, model prompt, account number, or source bank reference is stored in this report.

## AI decision
- **Superseded decision:** on 12 October, production financial enrichment was switched to tuned Cloudflare **Qwen3 30B A3B FP8** at user direction. The synthetic eight-row benchmark remains limited and weaker in one category/subscription field. The sole-admin synthetic comparison now supports Qwen3 original, Qwen3 tuned (/no_think soft switch) and GPT-OSS baseline, and is restricted to eight fully fictitious transactions per inference.
- Operator-provided screenshot, one run each: tuned Qwen3 28.73 estimated neurons / 5.7 s / 7 of 8 types / 7 of 8 categories / 7 of 8 subscription flags; GPT-OSS 67.36 neurons / 11.5 s / 7 of 8 types / 8 of 8 categories / 8 of 8 subscription flags. This is an *eight-row smoke test* with imperfect results, not a basis to promote Qwen automatically.
- Benchmarking itself never altered customer records. Subsequent PR #73 deliberately switched the production model and prompt/checkpoint identity, and the database Qwen provenance migration now enforces the new worker model. Prior stored GPT-OSS statements were not reprocessed.

## Exact uploaded-statement financial verification
- A PDF originally uploaded to the user's personal files was recovered locally and matched the original production document's exact file SHA-256. The comparison did not send the PDF to another external AI provider.
- The 7-page Kotak native-text statement independently yielded **129 financial rows**.
- A separate deterministic parse of the source document was compared to a database-generated ordered financial-row checksum over **transaction sequence, date, signed amount, running balance, and source page**. Both checksums matched exactly: 129/129 rows matched, with 128/128 consecutive running balance transitions.
- The bank PDF's independent debit/credit totals matched the stored statement metadata. This **does not** prove merchant identities, category appropriateness, statement completeness for *other* bank layouts, or the absence of phishing/malicious uploaded content.
- All three flagged rows were matched against their printed source and balances. One card transfer is sourced but ownership unresolved, one bill-number-only debit has no printed merchant purpose and is conservatively in Other, and one UPI credit adjustment is classified as a reversal while the original expense is not linked. Review flags remain and **were not silently cleared**.
- Personal Overview now displays the pending review count and links to the existing filtered ledger. Category rationales are visible on touch screens. See web PRs #85 and #86.

## Deployment and test evidence
- Processing backend Docker multi-stage verification (production deployment SHA e628e430aef38ca2e26c9c25b9ab6d84c36facec): **202 pytest tests passed** in 8.97 s. Includes synthetic Indian + international/multilingual layouts, parser/native PDF/OCR recovery, queue replay, corpus metrics and AI schema/authorization. Pytest/fixtures are not in final runtime image. See processing PRs #71/#72.
- Frontend production SHA 17bd3449c7a0905472844314b0620932a22709c9: **18 prebuild contract checks passed**, including deletion, processing queue, personal/CA scope, policy, consent, navigation and two new review UI checks; Next.js build READY. See web PRs #85/#86.
- A real production cloud OCR batch, repeated failure/retry under concurrent loads, full 202-test runtime integration, and detailed signed-in mobile/tablet visual verification remain untested.

## Access / security checks
- Supabase project region is ap-south-1. Financial/storage buckets are non-public; RLS enabled on reviewed financial/workspace/billing/consent/support tables.
- Exactly one internal platform-admin owner and one admin profile were observed. An authenticated-role SQL simulation for a non-member saw zero workspace, statement, transaction, support and payment records. Three privileged actions (CA usage, preparing CA workspace deletion and setting statement deletion intent) rejected the non-member and were run inside an explicit rolled-back transaction.
- The export RPC test with a **nonexistent** synthetic user was rejected earlier by its rate-ledger profile foreign-key check; this does **not** establish real-user export authorization behavior. Production currently has only one user profile. A second legitimate authorized test user is needed for real cross-user CA/client/export/delete/session tests.
- Vercel grouped runtime errors: none reported for either project over the inspected preceding 24 hours. Supabase exposes logs and 88 application audit entries at the time inspected; **180 days of India-located complete ICT-system logs are not yet proven**. Vercel/Supabase log export, retention and actual operator incident-response practices need separate verification.
- The project's sole operator must monitor support/privacy requests and maintain real incident and grievance procedures. A runbook in GitHub is not itself an operational guarantee.

## Visibility / subscriptions
- The Vercel frontend currently has SSO deployment protection enabled for hosted .vercel.app domains. An unauthenticated external browser was redirected to the Vercel login rather than the Bankverto marketing/pricing page. Protection was **not** disabled. Authenticated visual testing could not be independently performed using the available browser session.
- Razorpay plugin read-only orders check succeeded with zero results when checked. Database catalog has 10 paid plan rows, **zero enabled Razorpay plan IDs, zero active subscriptions and zero captured Bankverto payment records**. Payments remain intentionally deferred.
- Supplier/legal identity, applicable GST position, father-as-merchant verification and customer-disclosure facts must reflect real arrangements before charging customers. Do not invent company incorporation or GST registration.

## GitHub Actions blocker
- For both repositories, original GitHub Actions runs and one manual rerun each completed failure **before any runner step**, with runner_id 0 / 0 steps on Web and Processing. The cause was **not identified** from the API. Check GitHub Actions run-summary banners and account Actions/billing/quota/repository policy; do not assume code tests failed. GitHub's own troubleshooting guidance covers billing limits, job logs and workflow files.
- The current interim measure is running selected automated checks as required gates in Vercel production builds. This is not identical to CI tests on pull-request preview branches.

## Remaining operator-dependent actions
1. Manually review the three category/ownership flags against source pages 1 and 6; do not clear flags where purpose/ownership is uncertain.
2. Supply further independently annotated difficult statement layouts (scanned, encrypted, multi-currency, mixed bank styles) for source-level acceptance; one Kotak statement cannot certify all formats.
3. Perform authenticated 390px phone and tablet visual sweeps via user's live session, covering Personal/CA workspace, navigation, data tables, forms and footer. No external test has credentials to bypass Vercel SSO.
4. Test a legitimate second non-admin identity in a controlled environment for cross-user RLS, export, deletion, client sharing and session persistence.
5. Confirm incident contact, log retention/Indian jurisdiction, Cloudflare provider contract and practical privacy-response workflow.
6. Obtain the exact GitHub Actions job-preparation/billing error from the Actions run-summary UI and resolve without unapproved paid services.
7. Keep Razorpay catalog sync, real-money subscriptions, PAYG payments, refunds and webhooks deferred until the above prelaunch controls and genuine supplier information are accepted.

## Follow-up deployment — 12 October 2026

- **Processing** PR #73: Qwen3 tuned non-thinking, output budget 3072 tokens, strict output validation, updated prompt/checkpoint signatures and neuron costs; 345 backend tests passed after correcting one obsolete GPT-only test expectation. Supabase finalization now requires Qwen3 AI provenance and does not allow unrelated model finalization. Model value verified in Vercel production metadata. A new customer statement has **not** yet been reprocessed end-to-end under Qwen, so accuracy remains a monitored risk.
- **Web** PR #87 plus follow-up main commits: Upload highlights Statements/CA Documents; single-file transfers open live processing details; batches show Track processing; queued jobs say Waiting for processing instead of incorrectly implying extraction is underway. Analytics report and Billing routes highlight their logical parent navigation items. Support contact and legal policies were not hidden.
- Reviewed all 51 app page routes' source and associated landing/pricing/settings components for obsolete provider promises, dated examples, redundant links and unchecked legal certainty. Removed a duplicate report footer destination, internal prelaunch-readiness copy in the public supplier section, obsolete sample date, unqualified unlimited-budget copy and uncommitted integration promises. The statutory and contractual notices remain.
- The site is still behind Vercel Deployment Protection. No independent authenticated phone/tablet browser acceptance is claimed. Cross-user tests need a second legitimate test identity, log retention and incident operations require operator verification, and Github Actions runners still abort with zero steps.
