# Composition redesign and international support — 23 October 2026

This change responds to the user's screenshot and feedback that the previous typography pass was too subtle and mobile pages remained dense.

## Interface scope

All 56 source routes use the shared design system or their public/auth layout. This pass changes composition rather than only text sizes: ink navigation, soft working canvas, white task surfaces, meaningful header symbols, safe-area-aware phone navigation, separate upload intake/format panels, restructured phone record cards, a cash-flow graphic based on the landing page's labelled sample data, illustrated account entry and indexed policy reading. Zero shadows, the existing typeface, product data and access boundaries remain.

The full statement retention and external-processing explanation is in Privacy under `statement-processing`. The uploader keeps a visible processing/privacy link, purpose-labelled action and versioned acknowledgement. The existing server-side acknowledgement, account/workspace permissions, upload identity, quotas, storage and deletion behavior are unchanged. The two source contracts were updated to assert the new disclosure placement and retained acknowledgement rather than require a paragraph in the upload task.

Phone verification must use Chrome's actual viewport capability. Previous snapshot-only verification is not reused as proof of hydrated navigation or interactions. Verify the new dock, opened navigation, long filenames, exact currency values, record selection, privacy section links and dialog focus. Backend OCR and payment lifecycle tests are not repeated manually for this presentation change; the repository's required prebuild remains authoritative.

## International statements and currencies

Existing native-import support includes OFX 1.x SGML / OFX 2.x XML and QFX, camt.053, complete MT940 and single-sheet XLS/XLSX bank exports, alongside PDF/CSV/images. Native imports use the same financial validation, source-led currency, exact decimal values, workspace scopes and persistence. Formats do not certify every bank or language. Multi-account/multi-sheet messages, unsupported formulas and ambiguous source evidence remain restricted. Statement currencies are independent of IP-derived billing suggestions; currencies are not mixed into an invented FX total.

## International payments

The live merchant dashboard still offers a request for international cards. The existing draft uses Payment Gateway / Digital services and the existing P0803 data-processing purpose code. Its business description was edited to omit the URL and saved. Razorpay itself displays the registered site automatically for this integration; switching to an unrelated product or falsifying that record is not part of the request.

The supporting-details step requires the merchant to accept Razorpay's Terms, Merchant Agreement and Privacy Policy before Submit & Verify. Those terms were not accepted and no application, money movement, bank account activation or PayPal linking was submitted by the agent. Foreign checkout must retain merchant approval, explicit approved prices, verified provider plans and currency/subunit validation. International currencies in imported statements do not establish international charging approval.

## Verification

TypeScript, focused ESLint and targeted layout/disclosure/navigation contracts are checked before preview. Browser and deployment outcomes are recorded on the associated PR after completion. No new database migration, backend code or application dependency is needed.
