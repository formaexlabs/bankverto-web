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
| Current source retention | All three earlier browser originals were deleted after success. The retained four-page source recovery is recorded below. All saved rows retain source-row provenance. |
| Prior extraction/reliability | Earlier 129-row Kotak reconciliation, 24 hosted Personal/CA statements with 96 exact rows, independent format cases, queue/replay/lease regressions and previous browser passes remain accepted. The exact older source failure was repaired and retried through its normal UI; details are below. No unrelated crash/retry was injected. |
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

## Defects repaired in this pass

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

## Retained four-page PDF recovered

[Processing PR 112](https://github.com/formaexlabs/bankverto-processing/pull/112)
is merged as `69a901dd7c59ad12d34e648b156463d1e5854bce`.
Production deployment `dpl_FUz9P4C9fswpCXkarmn6hutEe6H7` is READY;
HTTP 200 health confirms processing `0.12.43` and extraction
`validated-extraction-v38`. All 1,145 local tests and 675 production-container
checks passed. GitHub Actions is not represented as a CI pass.

The attached original exactly matched the retained source SHA-256:
`8f45c2faef61371e4bb99eb93524e24b4bab7baf477fa8261fb27e4385a5df16`.
The generic repair handles spaced native date cells, dash placeholders in
printed balance rows, verified cross-page narration and explicitly labelled
summary/notices pages. The explicitly printed currency name supplies INR;
currency is not inferred from the bank. Financial ambiguity and contradictory
printed balances still fail closed. No customer PDF or transaction data was
committed.

The full read-only extraction path with pinned requirements produced 58/58
independently reconciled rows and zero extraction review rows in 8.38 seconds.
All 57 balance transitions and the one page transition matched; references and
wrapped narration were preserved.

The existing failed statement
`6503c292-ef93-4bbc-bb27-1bd7136763ab` was retried exactly once through
**Retry extraction** after deployment. The same job moved from historical
attempt 3 to attempt 4 and completed. All four stale page checkpoints were
rebuilt on v38. Qwen enriched all 58 rows, and the browser shows **Statement
ready**, **58 of 58 transactions organised**, and **7 of 7 stages complete**.

All 58 persisted rows match the verified source-derived extraction for serial,
date, amount, direction, balance, currency, source page, description and bank
reference. The page-two continuation remains attached to source serial 24 with
continuation provenance. Usage remained one entry; no duplicate document was
uploaded. The original and encrypted extraction checkpoints were removed only
after successful finalization. The user's attached copy was not deleted.
[Privacy-safe recovery receipt](proofs/retained-pdf-recovery-20261022.json).

## Only remaining non-domain inputs

1. **Microsoft Excel native observation.** Open the supplied workbook and
   record whether Excel asks to repair it. Integrity, data and LibreOffice
   checks are already closed and must not be repeated.
2. **TallyPrime native observation.** Use the existing synthetic pack in a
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
