# Pre-domain launch acceptance — 21 October 2026

Target launch: Friday, 23 October 2026. This is an evidence ledger, not a
production-readiness certificate. The owner will buy bankverto.com after the
work that does not depend on DNS. No domain, paid hosting plan or provider
agreement was purchased or accepted in this continuation.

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

## Domain-independent work still requiring acceptance or operator input

| Item | Current boundary / next evidence |
| --- | --- |
| Browser upload to queue | Existing direct-worker 24-job acceptance remains valid. The local browser chooser did not receive readable scratch fixtures; no new browser upload was accepted. Need readable client-side fixtures and real uploads in Personal and CA, including concurrent transfer, background tab, refresh, retry and a long Qwen statement. |
| Difficult real statements | 11 synthetic format cases and prior public examples do not certify universal bank coverage. Need consented originals with independent row/balance labels. |
| TallyPrime | Existing synthetic pack and exporter checks are ready. Actual first import and duplicate import must run in the disposable desktop company. |
| Desktop spreadsheet | Supplied downloaded XLSX integrity/data reconciliation is accepted; open it in Excel/LibreOffice and record whether it requests repair. |
| CA subscription/PAYG | Complete provider Test Mode purchase/capture/webhook/credit/refund checks against the isolated TEST database, then a separately authorized live check where required. Never fabricate successful production events or seed a plan and call it payment verification. |
| Ordinary account/device checks | Retain prior client-role/RLS acceptance. This continuation used the owner session; its scheduled export does not prove ordinary paid-role access. Responsive override did not report the requested width, so no new phone/tablet pass is claimed. |
| Operating facts | Sole-admin incident/support ownership is documented by role. The real responsible legal person/contact, provider account holders/acceptance records and complete log-location/retention facts remain factual inputs; a domain purchase cannot supply them. |
| Hosting | Account still identifies Hobby. Current Vercel terms restrict Hobby to personal non-commercial use. A paid public launch needs a compatible plan, permission or hosting decision; no paid upgrade is authorized by a launch deadline. |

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

The production upload page is also ready for the local fixture handoff. Browser
file selection and desktop Excel/Tally checks remain unverified. No additional
phone/tablet claim was made from a viewport override that did not take effect.
