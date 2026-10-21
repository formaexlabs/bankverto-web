# Acceptance follow-up — 21 October 2026

## Shipped and verified

- Backend PR 108: serial-led Amount / Dr/Cr extraction fixed; explicit financial
  sign conflicts rejected; release 0.12.41 / extraction pipeline v37 deployed.
- 1,100 backend tests pass. All 11 independently labelled synthetic format
  cases match exactly, covering 44 expected financial rows.
- Hosted isolated processing: 24 statements completed, 12 each in Personal and
  CA, with **96/96 exact financial rows**, required Cloudflare enrichment and
  zero original statement objects left in storage. The final uninterrupted
  18-job run used two lanes for 228.209 seconds; per-job p50 22.451s, p95 34.701s.
- Completed-job replay returned `already_completed` without duplicated rows.
- CA rules could fail finalization because `workspace_rule` provenance was
  missing from the database constraints. PR 146 fixes both source fields.
  A real Postgres regression and nine live CA rule matches passed. Production
  and TEST constraints were updated and verified; Personal rows stayed isolated.
- Web PR 146 is merged as `c499c1935f9d7f04b84ab96b7f8ce83ca6fa7f5b`;
  production deployment `dpl_3DV2X6ADsDp1Cs4Yp9VrARLtt9WW` is READY.
- All owned TEST users, workspaces, subscriptions, jobs, documents, rules and
  source objects were removed. The preexisting TEST user was preserved.

Detailed backend evidence is under `acceptance/2026-10-21` in the processing
repository's [evidence branch](https://github.com/formaexlabs/bankverto-processing/tree/evidence/format-load-20261021/acceptance/2026-10-21). It records the initial TEST schema drift and
temporary access interruptions as well as successful results. The hosted test
used direct worker HTTP, not browser uploads or the Vercel Queue transport.
This finite test is not a maximum-capacity or seasonal-traffic guarantee.

## Browser save/open

Chrome's production Personal report export, scoped to 13–19 September 2026,
reached **Export prepared** for Excel. The screenshot is under
`docs/proofs/acceptance-2026-10-21/excel-export-prepared.png`.

The supported browser download APIs did not return a completed local file.
Chrome's internal download manager was blocked by browser policy and was not
accessed through another route. Local browser save and desktop Excel open are
therefore **pending**. Previous authenticated CSV/JSON/XLSX response downloads
and independent file parsing in both workspaces remain valid evidence, but do
not establish this separate desktop interaction.

Desktop check: use the production export's **Download file again** control,
save the file, open it in Excel or LibreOffice, and confirm no repair warning
and the expected seven scoped September transactions.

### Download supplied by the user

The user subsequently supplied the downloaded XLSX. Its ZIP CRC and all XML
parts validate, with one Transactions worksheet, 23 columns and 14 data rows,
descending dates, no error cells, no formulas, no external links and no macros.
The financial fields match the production database exactly.

**Correction to the earlier seven-row expectation:** the workspace contains
two separately saved synthetic test statements, each with the same seven
financial rows. The workspace/date-range export correctly includes both,
giving 14 rows. Database grouping confirms two copies of each financial row
across these two documents. This is not export pagination repeating a row.
No statement or transaction was deleted during this check.

The file preserves four-place decimal amounts as text, following the current
exact-decimal export design; direct Excel SUM requires conversion. Ten rows
retain their review-required flag. Browser download/file integrity is now
verified from the supplied file. Desktop Excel's no-repair opening behavior
remains unconfirmed. Uploaded file SHA-256:
`48b8cc5d398b5e32db483989faa318f8d2ca893fd3016ee726dad00b7873744a`.
The uploaded workbook itself was not modified or committed.

## External TallyPrime

`docs/proofs/acceptance-2026-10-21/Bankverto-Tally-Test-Pack.zip` contains two
synthetic vouchers generated with the actual Bankverto exporter, four prefixed
test ledger masters, company-name configuration and exact expected results.
Independent XML parsing, Unicode, XML escaping, debit/credit signs and exact
balancing passed; the existing Tally contract test also passed.

Use the existing disposable test company the operator selected. Set its exact
name as described in the pack README, import masters, then transactions.
Expected first import: two vouchers, zero errors/exceptions, Payment 15.75,
Receipt 100.25, net bank debit **INR 84.50**. Record the actual import counts,
TallyPrime version, Unicode preservation and second-import voucher total.

The native TallyPrime application is outside available browser control. An
actual import and duplicate-import behavior have **not** been observed.
Current official instructions:
https://help.tallysolutions.com/import-data-from-xml-or-json/

## Operator/provider records still missing

Formaexlabs is the operator name supplied by the user. The user has described
an unregistered individual project; no incorporation is assumed or required by
this record. The following are unresolved operating facts, not software bugs:

| Record | What remains |
|---|---|
| Responsible operator | Verified legal person/identity behind the trade name; applicable business/contact/address and tax-status decisions remain undocumented. The user has chosen not to supply further public details. |
| Grievance/support ownership | Named person responsible, usable escalation contact and records of handling requests/refunds; publishing a policy alone does not verify these arrangements. |
| Provider accounts and agreements | Account holder/authorized contracting party and acceptance records for Supabase, Vercel, Cloudflare and Razorpay; Resend when configured. Standard DPA availability is not proof of the operator's account facts. A bespoke signed DPA is not presumed universally required. |
| Logs and retention | Which application/provider logs exist, actual retention/location, deletion coverage and access controls. The application security-event purge does not establish all provider log coverage. |
| Incident response | Designated owner/contact, reporting/escalation process and evidence-handling responsibilities. |

Provider-policy findings and primary references remain in
`docs/provider-operations-verification-2026-10-19.md`. Cloudflare's no-training
commitment does not establish every contract, log-location or retention fact.
No provider agreement, operator fact or legal sign-off was fabricated.

Backups are excluded at the user's request. Vercel commercial-hosting decisions
remain deferred at the user's request. SMTP/domain changes and real email
verification/recovery testing remain deferred until the .com transition;
Confirm Email was not enabled with the restricted default sender.
