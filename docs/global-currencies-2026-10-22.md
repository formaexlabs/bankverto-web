# Global currencies and statement imports — 22 October 2026

**Subsequent release, 23 October:** dedicated OFX/QFX, camt.053 XML, complete MT940 and single-sheet XLS/XLSX importers have since been implemented. The file-type exclusions in this historical release description are superseded by that native-import release. Bank-specific layouts still require acceptance. International card activation and approved foreign price/provider-plan configuration remain separate prerequisites. See `composition-redesign-2026-10-23.md` for the current dashboard observation.

## Delivery and activation

The web and processing changes form one release. Deploy the processing service first, then the web app. INR prices, provider IDs, workspace ownership, existing cancellation and atomic webhook/refund processing remain the default. No database migration is required.

International checkout is unavailable by default. The processing service alone reads `BILLING_LOCAL_PRICES_JSON`; the web app obtains validated public prices through the existing authenticated internal bridge. Configure entries only after the merchant account is approved for the corresponding payment method, currency and recurring flow. The connected Razorpay plugin is read-only and does not expose merchant international-activation settings.

Example shape (illustrative prices and provider IDs; not activated or real commercial terms):

```json
{
  "plans": {
    "personal_plus": {
      "USD": {"active": false, "amount_minor": 200, "provider_plan_id": "plan_REPLACE_WITH_LIVE_ID"}
    }
  },
  "packs": {
    "REPLACE_WITH_EXISTING_PACK_CODE": {
      "JPY": {"active": false, "amount_minor": 500}
    }
  }
}
```

Create each recurring provider plan with the exact product, billing interval, currency and amount, then configure its real ID and approved price. Enable entries individually with `active: true`. Checkout reads the live provider plan and rejects any amount/currency/interval mismatch before reserving a subscription. A changed displayed quote requires the customer to refresh. Existing subscriptions and PAYG retries use saved price snapshots after a price is changed or removed. Foreign subscription plan changes are intentionally unavailable; cancellation remains available through the paid term.

Foreign prices are fixed commercial prices, not live FX estimates. Never multiply INR paise by an unverified exchange rate or infer a statement currency from IP. IP location only suggests a billing currency; customers may override and save their preference. No raw IP is stored or sent to a geolocation vendor. Unsupported local billing explicitly shows INR rather than relabelling it.

Razorpay's zero/three-decimal subunits are honored, including the provider's final-zero restriction for three-decimal payments. Statement values retain their printed precision independently. The existing `payment_transactions.amount_inr_paise` field is a legacy name for the existing webhook/refund minor-unit ledger; always interpret it together with `currency`. Customer payment history now uses currency-specific exponents. No FX settlement or revenue conversion is implied by this field. The provider contract is saved on the subscription/PAYG metadata. The existing atomic webhook RPC continues to own entitlement, event ordering, refund and credit reversal. The billing bridge adapts a validated foreign provider-plan ID to the corresponding base-product lookup ID, while preserving the original ID in `bankverto_original_provider_plan_id` and leaving payment currency/amount unchanged.

Before enabling any foreign price, verify an actual approved test/live subscription, renewal, cancellation, PAYG capture, refund and settlement lifecycle. Synthetic tests do not establish merchant activation or bank settlement.

## Statement scope

File types remain PDF, CSV, JPG/JPEG and PNG. This release adds BOM-aware UTF-16 imports, explicit separator directives, bank preambles, exact repeated headers, additional ISO currency evidence and qualified dollar symbols, source-led three-decimal parsing, shared localized structured-PDF headers and document-evidenced US numeric dates. Ambiguous dates, currencies or malformed financial rows require review or fail closed. Raw narrations remain source evidence. Checkpoint extraction advances to v39 so older interpretations are rebuilt.

This does not certify every bank/layout or language. Non-Latin raster OCR still depends on installed language packs and original-statement acceptance. Native XLS/XLSX, OFX/QFX, QIF, camt.053 XML, MT940 and BAI2 are not newly enabled. Each needs a validated importer, upload/API/storage acceptance, source identity, quotas and regression fixtures before advertising it. Accept a bank/layout only against consented original statements with independently labelled dates, directions, amounts, row counts and balances.

## Data provenance

Generated snapshot inputs retrieved on 22 October 2026:

- Unicode CLDR territory currency and historical ISO currency data: https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-core/supplemental/currencyData.json
  SHA-256: `e50315091b1f34428480f82970be64159ad207af0bdcebe7faa6260d3e34c8a6`. Unicode license: https://www.unicode.org/license.txt
- Razorpay supported currency/exponent table: https://raw.githubusercontent.com/razorpay/markdown-docs/master/payments/international-payments.md
  SHA-256: `f5911dce115d56b7024689a4c179a196a7b2b50ea21afab2066b1f960c97a506`. The retrieved table contains 128 explicit currency entries. Only these are accepted for configured checkout; the marketing headline is not a capability list.
- Provider subunit rules: https://razorpay.com/docs/api/orders/create/
- Merchant eligibility and activation: https://razorpay.com/docs/payments/international-payments/
- Geolocation header reference: https://vercel.com/docs/headers/request-headers

The country map is a convenience suggestion from CLDR tender data; multiple current currencies or missing regions stay unresolved. Provider exponents override CLDR display/cash conventions in source decimal disambiguation where they differ (for example IQD). Historical source currency codes are retained for older statements, but are not automatically enabled as checkout currencies.
