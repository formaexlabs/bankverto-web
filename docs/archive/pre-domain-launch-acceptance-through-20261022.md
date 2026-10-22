# Pre-domain launch acceptance — 21 October 2026

Target launch: Friday, 23 October 2026. This is an evidence ledger, not a
production-readiness certificate. The owner will buy bankverto.com after the
work that does not depend on DNS. No domain, paid hosting plan or provider
agreement was purchased or accepted in this continuation.

## Reconciled status after cross-chat review

This section supersedes the broad remaining-work summaries in earlier chats
and reports. The 21 October summary incorrectly made partly completed areas
look wholly untested. Completed checks stay accepted unless a specific change
or observed regression justifies repeating them. A missing later mention is
not a reason to reopen a check.

| Accepted evidence to preserve | Receipt and boundary |
| --- | --- |
| Browser upload through queue and enrichment | The 15 October authenticated synthetic CSV run saved three rows and deleted the original. A four-page synthetic PDF completed with seven exact/enriched rows, closing balance 885.00, and verified source/checkpoint deletion. See `mobile-reliability-verification-2026-10-15.md`. Browser upload is not wholly unverified. |
| Background execution | On 9 October the seven-page job continued through server deliveries while the browser was absent. This proves continued execution, not terminal completion or acceptable speed. See `background-processing-2026-10-09.md`. |
| Long-statement financial accuracy | The existing seven-page Kotak statement has 129/129 verified financial rows and 128/128 balance transitions; the 11 October conversation also records 122/122 nonblank references and 129/129 source narrations. `Yearly Statement.pdf` is the same sample. See `production-readiness-verification-2026-10-12.md`. This historical acceptance is retained; it is not a new current-model browser recovery run. |
| Current hosted extraction and replay | 24 Personal/CA statements, 96/96 exact financial rows, required enrichment, completed replay protection and source deletion passed on 21 October. Eleven independent synthetic format cases matched 44/44 rows. These used direct worker HTTP, not browser uploads or Vercel Queue transport. See `acceptance-followup-2026-10-21.md`. |
| Personal Plus billing | Non-admin Test Mode capture, simulated renewal, processed full refund and cancellation request are accepted. The real INR 199.00 capture and entitlement repair are accepted; provider settlement is now reconciled. Actual future recurring renewal, cycle-end cancellation, live refund and recipient bank credit are separate observations, not reasons to repeat the accepted Test Mode run. See `razorpay-provider-acceptance.md`. |
| Downloads and role isolation | The supplied browser-downloaded XLSX validates and all 14 financial rows match the database. Authenticated CSV/JSON/XLSX bytes and Tally XML were parsed. Ordinary client browser/RLS, foreign-client denial, pagination and recorded narrow-screen checks remain accepted. Seeded role fixtures do not establish provider payment activation. See `acceptance-followup-2026-10-21.md` and `client-portal-and-download-acceptance-2026-10-21.md`. |
| CA/PAYG provider lifecycle — 22 October | Actual TEST Solo activation/capture, simulated renewal, cancellation request, processed subscription refund, PAYG decline→capture, +100 pages and processed full-refund −100 reversal are now verified. Twenty-one authenticated provider events processed without error across the initial and post-fix runs. Future cycle-end cancellation and live-domain cutover are separate. See the 22 October receipt below. |
| New scheduled-export acceptance | The actual production Cron/queue generated 14 rows in one attempt; repeat dispatch did not duplicate the export. The temporary schedule is disabled. This was an owner run. |
| New retention repair | Three expired generated files were physically removed after deployment; a repeat sweep preserved the fresh export and all three recoverable failed originals. Backend 1,113 tests and the clean frontend production build passed. |

After the 22 October provider run below, two acceptance groups still lack complete evidence:

1. **Current-release combined browser reliability:** UI-driven Personal/CA
   simultaneous uploads, hidden-tab return, refresh/retry recovery and a
   measured long-statement completion through the current Qwen/queue path.
   Reuse the accepted extraction and prior browser evidence; report only this
   remaining combination, not "browser upload untested" or "long statements
   untested".
2. **Native application observation:** actual TallyPrime first import and
   re-import counts, and opening the supplied XLSX in desktop Excel without a
   repair prompt. The exporter, browser download and file-integrity checks
   remain accepted. Older wording that a workbook was "opened" does not name
   a native Excel session and cannot alone establish that observation. Native
   applications are unavailable to this browser environment.

Owner decisions are preserved separately: **Formaexlabs** is the supplied
operator name; keep Vercel, defer the commercial-hosting decision; backups are
excluded; SMTP and domain-dependent Resend/Razorpay changes wait for the owned
.com. Do not repeatedly ask for the address/grievance/tax details the owner
has declined, or describe these decisions as unfinished engineering. Provider
log-retention coverage is partially documented, with the application purge and
monitoring already implemented. The remaining provider facts stay recorded in
`provider-operations-verification-2026-10-19.md`; deferral does not manufacture
missing facts or a compliance/hosting-permission certification.

Wider real-statement coverage is ongoing quality work. The finite accepted
corpus does not imply universal bank coverage, but a generic demand for more
samples must not repeatedly replace the concrete acceptance groups above.

## New live evidence

### Scheduled export

The signed-in owner saved a monthly JSON schedule through the production
Reports dialog. Only the new schedule's due timestamp was brought forward for
this controlled run. The Vercel dashboard's normal export Cron **Run** control
then invoked the production endpoint; the deployed secret was handled by the
platform, not entered into a shell.

- Web deployment: `dpl_3DV2X6ADsDp1Cs4Yp9VrARLtt9WW`.
- Schedule: `182006eb-cebe-4f51-8747-173e04c82064`.
- Runtime evidence: root sweep queued at 18:27:44 UTC; schedule dispatched at
  18:27:51; continuation returned idle at 18:27:54.
- Export: `4d0cf650-3644-4169-8cc3-ba0cddeb2a71`, completed at
  18:27:58 UTC, one attempt, no error, 14 rows for 1–30 September.
- Private generated object: application/json, 7,818 bytes; expiry 28 October.
- Repeating the Cron Run produced no second export. The temporary schedule
  was disabled through the Reports dialog; no pending dispatch remains.

This verifies an owner-created schedule through the real Cron and queue
callbacks, generation and persistence. It is a manually triggered due schedule,
not an unattended overnight calendar observation. The row count agrees with
the two existing seven-row synthetic September statements. Download automation
timed out; the saved file's bytes were not independently parsed in this run.
Ordinary paid-user/CA eligibility remains separate from this owner run.

### Razorpay settlement

Read-only Razorpay API inspection confirms payment `pay_TpNQNsevoFAWrd` remains
captured for **19,900 INR paise**, with zero refunded amount. The October
reconciliation report links that exact payment and order to settlement
`setl_TqTovS0N2JMeIR`, **processed**, INR 19,900 paise, zero reported fee/tax,
with `settled=true` and a bank transfer reference. No payer contact, VPA or
transfer reference is copied into source.

Provider settlement is now verified. Receiving-bank credit is not independently
observed. Live refund, next real renewal, terminal end-of-term cancellation and
CA/PAYG provider lifecycle remain unverified. Production's PAYG credit ledger
contains no purchase entries; a synthetic regression is not a provider receipt.
No charge, refund or subscription was initiated during this continuation.

## Retention defect and repair

Three completed export files created 4 October were still physically present
after their 11 October expiry. Download expiration was enforced, but the daily
source cleanup did not delete generated exports.

Processing PR 109 adds a bounded sweep of expired completed export files to
the existing authenticated daily cleanup. It verifies each immutable
workspace/export path, deletes the physical object, checks absence and clears
only storage_path. Metadata and audit history remain. Failures stay retryable;
unexpired and in-progress files are excluded. Release 0.12.42 retains extraction
pipeline v37. The regression suite is included in the container build.

The matching web change checks expiry before missing-file readiness, preserving
HTTP 410 after cleanup, and reports the expired-file deletion count from the
internal Cron response. No database migration is required.

Validation: 1,113 backend tests passed, including 38 focused source/export
cleanup and queue-bridge checks. Frontend TypeScript, Excel archive/polling,
scheduled-export boundaries, retention routes and the complete prebuild suite
passed. A copied local Next cache initially failed to load; a clean cache build
completed. A copied Python environment initially lacked its interpreter link;
restoring the runtime link made the real subprocess extraction test and full
suite pass. Neither environment problem was masked by a product code change.

Three original statement objects remain linked to failed documents and are
retained for recovery. They are not expired generated exports and must not be
deleted by this repair.

Production receipt: Processing PR 109 merged as
`e71cc8f8011fabcd875f377ee1fe0f269a41db05`; deployment
`dpl_8d4QLA3UDvgEHU38G2hgP9eKZhi1` is READY. Running the existing source-cleanup
Cron through Vercel removed all three expired generated objects and cleared
their file references. All three export records retain completed status and
their original expiry dates. The new unexpired 14-row export remains present;
all three failed statement source objects remain present. No new web runtime
warning/error appeared in the inspected three-minute window.

## Detailed boundaries for the remaining acceptance

| Item | Current boundary / next evidence |
| --- | --- |
| Current browser reliability combination | Preserve the earlier successful UI upload/queue and long-statement accuracy receipts above. No new upload was accepted in this continuation because the chooser lacked readable fixtures. The missing current-release evidence is the concurrent/background/refresh/retry/long-Qwen combination in Personal and CA. |
| Wider statement corpus | Ongoing quality coverage, separate from the three remaining acceptance groups. Finite tests do not certify universal bank coverage. |
| TallyPrime | Existing synthetic pack and exporter checks are ready. Actual first import and duplicate import must run in the disposable desktop company. |
| Desktop spreadsheet | Supplied downloaded XLSX integrity/data reconciliation is accepted; open it in Excel/LibreOffice and record whether it requests repair. |
| CA subscription/PAYG | Complete provider Test Mode purchase/capture/webhook/credit/refund checks against the isolated TEST database, then a separately authorized live check where required. Never fabricate successful production events or seed a plan and call it payment verification. |
| Ordinary account/device evidence | Retain the accepted Personal paid-role, client-role/RLS and recorded responsive results. This continuation adds an owner schedule run only; its ineffective viewport override adds no device evidence and invalidates none of the earlier passes. |
| Operating/provider facts | Owner decisions and partial provider inventory remain recorded separately above and in the provider runbook. Do not reopen them as new implementation tasks. Missing factual evidence is not silently marked verified. |
| Hosting | Keep Vercel; commercial-hosting decision deferred by the owner. No upgrade or migration is authorized. Existing account/policy observations remain in the provider record; no repeat inspection is needed absent a change. |

Backups remain excluded under the owner's earlier instruction. The application
security-event purge succeeded 21 October at 03:17 UTC; this does not establish
complete provider log retention or location. Existing provider inventory and
incident procedures remain in the operating runbook.

## Work intentionally held for the owned domain

1. Register bankverto.com, add the apex/www hosts to Vercel, and use the exact
   DNS values returned by the provider; verify TLS and one preferred host.
2. Verify the owned sending domain in Resend, including its actual DNS records.
   Enter a restricted sending credential directly in Supabase custom SMTP.
   Install the prepared templates in `supabase/templates`.
3. Coordinate production `NEXT_PUBLIC_APP_URL`, Supabase Site URL and exact
   allowed callback/reset destinations, `lib/seo.ts`'s canonical origin,
   sitemap/robots/social metadata, and the Razorpay website/domain settings.
   Keep the current functioning host until controlled checks pass.
4. Test delivered recovery first, then enable Confirm Email and verify new
   signup, denial before verification, confirmation, resend, reused/expired
   links and recovery. Check that every delivered link uses the owned host.
5. Verify the live payment callback/webhook configuration after cutover and
   smoke-test Personal/CA upload, transaction review, export, cancellation,
   unauthorized access and phone/desktop navigation with ordinary accounts.
6. Only after acceptance, remove obsolete deployments and eligible disposable
   data while retaining the active production release and recoverable sources.

Sources: current account/API observations above, Vercel Hobby documentation
https://vercel.com/docs/plans/hobby, and the existing provider/SMTP runbooks.
The Friday target does not change any unverified entry to passed.

## Final continuation receipt

Web PR 147 merged as `7a90b551a00281b19e6fe921cfd8a6dc534bfd1f`;
production deployment `dpl_DV3MSC28jcxp3f8NAozubdYM83wa` is READY. The final
local build generated all 106 routes. A second production retention sweep left
zero expired file references, one unexpired export object and all three
failed-statement originals. The temporary schedule remains disabled.

The pre-existing ordinary TEST account signed in normally and created empty
workspace `686e717c-b5a9-41e5-a062-0673322d1c08`, labelled SYNTHETIC CA PAYG
acceptance 20261021. Choosing Solo produced TEST subscription
`sub_TqfHRt4hT6tDsb` (local row `42020909-f7bf-4727-baf7-5ec1ede30e79`).
Razorpay Checkout explicitly showed Test Mode and the INR 699 plan. Its
documented subscription test card was used; no real payment instrument was
entered. The offered mock-bank redirect remained blank and the provider UI
ended with "Payment could not be completed". Closing checkout showed the
application failure message and restored its plan buttons.

Independent TEST queries and the customer billing page show the subscription
still created/unactivated, workspace Free, no payment rows, zero extra-page
credits and no new provider webhook receipts. This is a failed provider test,
not CA/PAYG acceptance or proof of an application defect. The provider dashboard
now requires login; its sign-in page and the isolated billing page were left
ready for handoff. The empty TEST workspace and unauthenticated created
subscription are retained for this investigation; no statement files or paid
entitlements were seeded. No production subscription or payment was changed.

The production upload page is also ready for the local fixture handoff. No new
browser file selection was accepted in this continuation; earlier browser
upload receipts remain valid. Native Excel/Tally observations remain missing.
No additional phone/tablet claim was made from the ineffective viewport override.

## Additional non-domain pass at 19:26 UTC

### Native spreadsheet-engine acceptance

The exact owner-supplied XLSX, SHA-256
`48b8cc5d398b5e32db483989faa318f8d2ca893fd3016ee726dad00b7873744a`,
opened in the installed LibreOfficeDev 26.8.0.0.alpha0 native Calc engine in
headless mode. The process exited zero and exported all 14 data rows and 23
columns. An independent comparison of every header/data cell against the
original XLSX XML found zero differences. The source hash remained unchanged.
Receipt: `proofs/browser-acceptance-2026-10-21/calc-acceptance.json`.

This closes the additional native Calc import/reading check. It is a development
LibreOffice build and a headless execution, not a Microsoft Excel GUI session
or an observed desktop repair-prompt interaction. The supplied workbook was
not modified or committed. Its existing exact-decimal text-cell design remains.

### Reproducible long-statement fixture

`scripts/build-browser-acceptance.py` creates a clearly synthetic seven-page,
129-transaction PDF, two four-row CSV fixtures and independent exact labels.
First/final pages were rendered and visually inspected. The actual v37
page-extraction/parser path recovered 129/129 exact financial rows and source
pages; all balance transitions match and the closing balance is INR 91,448.98.
Local extraction took 0.605 seconds. `verify-browser-long-fixture.py` and
`proofs/browser-acceptance-2026-10-21/local-long-extraction.json` record the
comparison. An initial comparator compared Python date objects with strings;
normalizing that representation corrected the comparison without a product
change. This is local extraction evidence, not live Qwen or queue acceptance.

### Actual connection blockers

The local Browser connector reported that it requires the originating browser
context. The computer inventory exposed no laptop applications and only a
remote cloud Chrome browser. No native TallyPrime or Microsoft Excel session
was available.

Bankverto's secure sign-in reported submitted, and the fresh dashboard visibly
showed the signed-in owner. The browser then rejected further control because
retained native credential data was restricted. Its requested fresh-tab
recovery, runtime reset and explicit browser selection could not resume safe
control. No file chooser selection or upload was completed, no browser
concurrency/background/retry result is claimed, and no sign-in screenshot could
be captured after that block. The new fixtures are under the documented shared
directory; browser paths start `/home/oai/share/837e334626b1/` while corresponding
executor paths start `/workspace/scratch/837e334626b1/`.

Razorpay's dashboard opened a sign-in screen. Its connector exposes read-only
payment/order/refund/settlement operations, not the subscription Test Mode
controls required here. No provider test was attempted through another account
or a lower-level sign-in path.

A direct isolated hosted-worker continuation was also prepared, but the
connection did not return the existing sensitive TEST service-role/shared-secret
values. Execution stopped before setup, so no new hosted job, synthetic user,
subscription or storage object was created. No credential was rotated or
protection disabled. The temporary preview share created for that attempt was
revoked; its private local configuration was removed.

At 19:26:04 UTC, the existing CA test fixture still had zero documents and zero
payment rows. Subscription `sub_TqfHRt4hT6tDsb` remained `created`. This is
unchanged failed-checkout evidence, not successful CA/PAYG acceptance.

No production code, deployment, domain, paid plan or prior owner decision was
changed by this pass. Browser/hosted Qwen recovery, CA/PAYG provider acceptance
and native Tally/Excel GUI observations remain blocked by the exact access
limitations above. Prior accepted processing, billing, export, isolation and
responsive evidence remains accepted.

## Local Chrome follow-up — 21 October; state rechecked 22 October

Local Chrome successfully connected through the extension on 21 October.
The signed-in production upload page, isolated TEST CA billing page, GitHub
fixture page and Razorpay dashboard were accessible. This supersedes the
earlier statement that no local browser connection was available.

### Production retry actually exercised

The ordinary production UI's Retry extraction control dispatched job
`28d51cad-984f-4412-97e1-59de1b5176b0` for document
`6503c292-ef93-4bbc-bb27-1bd7136763ab`. The worker reached extracting/20%,
attempt three, and failed at 19:47:35 UTC on 21 October with
`incomplete_extraction`. No transactions were finalized.

This source is a **different four-page PDF**, 175,905 bytes, SHA-256
`8f45c2faef61371e4bb99eb93524e24b4bab7baf477fa8261fb27e4385a5df16`.
It is not the earlier seven-page Kotak source or the new synthetic 129-row
fixture. Its first page failed before AI enrichment; enrichment completed/total
rows remained 0/0. Pages two and three still have historical v33 checkpoints,
and page four has its older failure. Code review confirms that older-pipeline
checkpoints are invalidated when reached; the current retry stopped on page one
before reaching those checkpoints. Do not infer that stale checkpoints caused
this failure or that Qwen rejected these rows.

The row-coverage/financial checks remain enforced. Determining whether this
source is complete and fixing any parser defect requires the exact bytes and
independent page/row verification. The available seven-page PDF has a different
hash and cannot substitute. Two Library title searches found no matching failed
source; no claim was made that the file cannot exist elsewhere.

On 22 October the database still showed the same failed attempt, zero finalized
rows, one usage-ledger entry, source_deleted_at null and the original's Storage
catalog entry present. This confirms failed-source retention metadata and no
duplicate usage rows; it is not a new physical Storage download or a new
successful extraction result. Do not repeatedly retry this known failure
without new source-level evidence or a relevant repair.

### Provider Test Mode investigation

Razorpay's authenticated dashboard was explicitly switched from Live to Test
Mode. The existing Solo subscription `sub_TqfHRt4hT6tDsb` showed Created,
Awaiting authorisation, no customer and zero payments; its test order was
Issued. The dashboard notes matched the isolated TEST workspace and plan.

Its hosted subscription page opened the checkout and visibly showed Test Mode.
No test-card details or payment submission were entered during this local
Chrome continuation. The customer application's billing page remained Free
with zero extra credits and no CA payment history. The 22 October database
recheck still found the subscription created and zero payment rows. Personal
Plus evidence remains accepted; this does not close CA/PAYG acceptance.

### Remaining access boundary

The GitHub fixture's supported download-event operation timed out, and no local
download path was obtained. No new synthetic browser upload was completed.
On 22 October two Browser calls failed during JavaScript sandbox startup.
This is a browser-control initialization failure, not evidence of a Bankverto
or Razorpay sign-in failure. The requested Chrome workflow could not resume.
No alternate browser or lower-level browser-control path was substituted.

The remaining live evidence is therefore current browser upload/background/
refresh recovery, completed long-statement Qwen processing, CA/PAYG provider
capture/webhook/credits/refund, and native Tally/Excel GUI observations. The
newly isolated four-page extraction failure needs source-level investigation.
All earlier scoped passes and the owner's domain/hosting/backups decisions
remain preserved. No production code or provider/payment configuration was
changed by the 22 October investigation.

## Chrome provider acceptance — 22 October 2026

This section supersedes earlier failed/unactivated CA wording. All actions used
Razorpay **Test Mode** and isolated TEST database `jqxxewugoesmeovcycti`. No real
payment instrument, production charge/refund, domain or paid hosting change was
used. The ordinary TEST account and existing synthetic CA workspace were reused;
no paid entitlement or successful provider event was seeded.

### Newly accepted provider evidence

- Existing Solo subscription `sub_TqfHRt4hT6tDsb` activated through the hosted
  customer checkout in local Chrome. A fictitious supported domestic test card
  and dummy test OTP completed the flow; the earlier blank mock-bank redirect
  was not needed. Initial payment `pay_TqofPATEdZCc95` captured INR 69,900 paise.
  Billing displayed Solo active with 800 monthly plan pages.
- Dashboard **Charge as success** produced a simulated renewal. Its initial toast
  reported retry scheduled; the provider subsequently captured
  `pay_TqoxWL0Z4l0wM0` on `order_TqoxUtWTxky6Yb`, and authenticated webhooks
  advanced the period to 21 December, 18:30 UTC. The earlier toast is not the
  terminal outcome. This is a Test Mode simulated cycle, not a real future renewal.
- The application's Cancel renewal dialog succeeded. `cancel_at_period_end`
  is true, and Billing says renewal cancelled with paid-period access continuing.
  No future cycle-end cancellation is claimed.
- PAYG order `order_TqoyCv86eCJZiO` initially declined an international fictitious
  test card. `payment.failed` processed, with zero credits. Retrying inside the
  same provider checkout with the supported domestic test card captured
  `pay_Tqp0cAjHBQuT2L`, INR 9,900 paise. Exactly one purchase ledger entry added
  100 pages; Billing showed 100 PAYG pages.
- Full PAYG refund `rfnd_Tqp4AZ22cYHHrE` processed. Exactly one linked
  `payg_refund_reversal` entry removed 100 pages, leaving zero. Later authorized
  and order-paid notifications did not duplicate the purchase.
- Full simulated-renewal refund `rfnd_Tqp8tPeUT4Bqk6` processed for INR 69,900
  paise. Payment history shows refunded. Subscription refunds reconcile money;
  the existing application does not automatically cancel the mandate or shorten
  the subscription period. The separate renewal-cancellation request remains set.
- Sixteen provider events, including both processed refunds, have processed_at
  and no processing_error. The JSON receipt records exact IDs/timestamps without
  payer contact, full webhook payloads, credentials or card details.

Receipt: `proofs/ca-payg-provider-2026-10-22.json`. Screenshots preserve initial
Solo activation, the 100-page purchase, and the final refund/cancellation state.

### Defects found and repaired during the live checks

Processing PR 110 fixes first PAYG reservation. Pinned PostgREST returns None for
an empty maybe_single response; accessing .data prevented the first purchase.
The bounded list lookup preserves actor/workspace scope and idempotency. The
HTTP-level regression reproduced the defect; all 12 targeted billing tests pass.
Production/test deployments at `fc76e7935773fad6a5a19ab990d69172714f8ab6` are READY;
the deployment container also ran 652 checks successfully. GitHub Actions did
not start because of the account's failed-payments/spending-limit restriction;
this was not represented as a successful CI test run.

Web PR 148 fixes failure→success inside the same checkout. A declined attempt
must not settle the entire checkout promise or release the purchase lock while
the provider offers retry. On a later valid signed success callback, an earlier
failed order may return 202 pending without changing payment state or credits;
the same known failed payment still returns 409. HMAC and ownership checks stay
enforced. The checkout and real-HMAC regression suites pass. Production commit
`54dc59c4fafe1600ccc0f377d4a31d69b92e761a`, deployment
`dpl_HjfVK9bHsDwmiPaq6n1GUopBvxAF`, is READY after the full prebuild/Next build.
The isolated TEST branch receives the same four-file patch for a Chrome retest.

### Remaining concrete access boundaries

The local Chrome chooser was exercised with the seven-page synthetic fixture.
It returned no selected file and the application rejected an empty/invalid file;
no new upload, processing job or page usage was created. The documented browser
recovery step is enabling **Allow access to file URLs** for the ChatGPT Chrome
extension. Do not replace prior accepted upload evidence with this access failure.

The source download operation also timed out. The known four-page
`incomplete_extraction` case still needs its exact original bytes; no speculative
parser change or repeat retry was made. Desktop Excel/TallyPrime GUI control is
not exposed. These boundaries leave the combined current-release browser check,
the specific four-page recovery and native GUI observations open. Owner domain,
operator, hosting, backup and provider decisions remain as recorded above.

### Post-fix Chrome retry acceptance

The isolated TEST preview `aa25ce47cbcd028db1cf0b6c01d353451c88ac23`
(deployment `dpl_EHzYj6oL73HhmN5uEob3LBtHt7sD`) is READY. Its stable test alias
was moved to that deployment, preserving the existing Test Mode credentials,
protection and webhook destination. The first attempted preview build was
cancelled by the project's intentional non-production ignored-build rule; the
explicit one-off test build passed without changing that persistent rule.

A new controlled INR 99 test purchase used order `order_TqpFOcwpVlAUYa` and local
payment `94d78e5a-f791-48ae-bb2d-c67f7b9eeec6`. A declined fictitious international
card produced `pay_TqpGJip8yI2ovb`; the application correctly kept its purchase
control disabled while provider retry remained open. The same checkout then
captured `pay_TqpHRKlEkRaqDi` with the supported domestic test card. Chrome
**automatically returned to Billing**, showing exactly one additional 100-page
purchase and the captured payment, without the obsolete failure message.
This is the deployed browser regression check, in addition to the offline tests.
Screenshot: `proofs/checkout-retry-success-20261022.jpg`.

The final retry purchase was fully refunded as `rfnd_TqpKhpfplr2c4x`.
Its `refund.processed` event applied at 04:46:52 UTC. The linked ledger has
exactly +100 purchase and −100 reversal; the workspace's final extra-page
balance is **zero**. Both TEST PAYG purchases are refunded. All 21 distinct
provider receipts across the initial and post-fix runs processed without error.
The final billing screenshot preserves the closed refund/cancellation state.
No further payment attempt, production subscription change or domain action is
pending from this pass.
