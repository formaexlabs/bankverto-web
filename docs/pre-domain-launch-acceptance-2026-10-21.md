# Pre-domain launch acceptance — current status, 22 October 2026

This is the authoritative current status. Earlier failed checkout, unavailable
Chrome and unreadable-fixture statements are historical, not open tasks.
Completed checks reopen only for a relevant change or concrete regression.
The original chronological ledger is preserved in
[the historical archive](archive/pre-domain-launch-acceptance-through-20261022.md).

## Closed acceptance

| Area | Accepted result and boundary |
| --- | --- |
| Current production Personal long PDF | UI upload, refresh during processing, background execution, Qwen enrichment and final persistence: 129/129 exact financial rows, narrations and PDF pages. One attempt, 156.73 seconds. |
| Current production simultaneous Personal/CA | Seven-page CA PDF and four-row Personal CSV submitted 3.38 seconds apart. Both completed on their first attempt: CA 129/129 exact financial rows and source pages in 164.87 seconds; CSV 4/4 exact financial rows in 16.49 seconds. CA refreshed while extracting and continued in background. |
| Current source retention | All three newly successful originals absent from Storage catalog and marked deleted. The older failed source remains present with zero finalized transactions. All new rows retain source-row provenance. |
| Prior extraction/reliability | Earlier 129-row Kotak reconciliation, 24 hosted Personal/CA statements with 96 exact rows, independent format cases, queue/replay/lease regressions and previous browser passes remain accepted. No new crash/retry was injected in this pass; the concrete older source failure remains below. |
| CA/PAYG Test Mode | Activation/capture, simulated renewal, cancellation request, refunds, +100/-100 page ledger and checkout decline→retry→success accepted. All 21 provider events processed without error; final PAYG balance zero. Do not repeat. |
| Personal payments | Previously accepted activation/capture/refund/simulated-renewal/cancellation checks remain accepted. INR 199 provider settlement reconciled; recipient-bank credit and future real renewal/cycle-end cancellation are separate observations. |
| Exports | Browser-downloaded XLSX integrity and all 14 database rows accepted. Native LibreOffice read preserved 14×23 cells with no differences. Scheduled export produced 14 rows through real cron/queue without duplication; temporary schedule disabled. Expired generated-file cleanup deployed and verified. |
| Security/roles/devices | Existing scoped RLS, client denial, role and responsive receipts remain accepted. No new universal security/device certification is implied. |

Current production browser evidence:
[structured receipt](proofs/browser-combined-20261022.json) and
[CA completion screenshot](proofs/ca-browser-long-20261022.png).
PDF comparisons cover dates, original narrations, exact amounts, directions,
balances, currency and source pages. CSV uses source-row provenance; unlike a
PDF it has no physical source_page, so the fixture's inherited page=1 label is
not used to manufacture a failure. This is financial extraction acceptance,
not proof that every model merchant/category suggestion is correct.

## Defect repaired in this pass

The new browser run exposed model Income classifications on debits and
unsupported purchase-category guesses for explicit, unlinked refunds.
[Processing PR 111](https://github.com/formaexlabs/bankverto-processing/pull/111)
is merged as `148b34f3e64bbacda744345e56b1a1cdd03cb5b2`.
Production deployment `dpl_3QxpyS7oDDMnjx3HV3yiK2n7WARJ` is READY;
the health endpoint returns HTTP 200 with required Cloudflare Qwen configured.

The final reconciliation guard uses printed expense purpose or reviewable Other
for contradictory debit Income; an explicit refund without original-purchase
evidence becomes reviewable Refunds & Reversals. It preserves manual/workspace/
merchant-memory categories and linked reversals. Financial fields are unchanged.
62 focused tests and 660 deployment-container tests passed. GitHub Actions'
previous account execution restriction is not represented as a CI pass.
The three browser jobs ran before this category-only patch; their financial
extraction results remain accepted. Existing saved categories were not rewritten.
General model category suggestions remain reviewable product output, not a
guarantee of perfect accounting purpose.

## Only remaining non-domain inputs

1. **Specific four-page source failure.** Document
   `6503c292-ef93-4bbc-bb27-1bd7136763ab` still has `incomplete_extraction`
   on page one before Qwen, zero finalized rows and its retained original.
   This is a different file from both accepted seven-page samples.
   Local Chrome successfully downloaded it and selected it from Downloads as
   `2411236818_statement (1).pdf`. Selection was removed without submitting:
   no duplicate upload, retry or quota use. Browser download paths are on the
   laptop; the analysis filesystem still does not hold those bytes. Attach that
   exact original here to reproduce and repair safely. Do not blindly retry.
2. **Microsoft Excel native observation.** Open the supplied workbook and
   record whether Excel asks to repair it. Integrity, data and LibreOffice
   checks are already closed and must not be repeated.
3. **TallyPrime native observation.** Use the existing synthetic pack in a
   disposable company; record vouchers created on first import and
   created/altered/ignored/error counts on re-import. Export/XML validation is
   already accepted. This session exposes browser control, not these native apps.

These inputs are not marked passed or replaced with another generic test loop.
The synthetic production results remain available for review. A new empty
synthetic client in the isolated payments-test workspace was not processed:
that site's upload UI correctly disclosed missing processing configuration.
Production CA acceptance used the pre-existing synthetic production client.

## Owner decisions and official-domain work

Preserve Formaexlabs, keep Vercel, defer commercial-hosting decisions, exclude
backups, and do not repeatedly request declined operator details. Partial
provider log-retention facts remain in the operating record; deferral does not
certify unknown facts. These are not newly unfinished coding.

When bankverto.com is owned: configure Vercel DNS/TLS/preferred host; Resend
sending DNS and Supabase SMTP/templates; application URL, exact Auth callbacks,
canonical/sitemap/metadata and Razorpay website settings; then test delivered
confirmation/recovery, cutover callbacks/webhooks and a focused official-domain
smoke pass. Keep the working host until cutover succeeds. No domain, hosting
purchase or production payment was made in this pass.
