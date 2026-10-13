# Bankverto commercial catalog v2 — activated

**Status:** Free and paid catalog values are active in the Supabase billing catalog as of 13 October 2026. Paid checkout remains disabled; no Razorpay plan IDs were activated. New monthly limits apply immediately; previously stored documents and transactions are preserved.

## Current pricing (INR)

| Product | Plan | Monthly | Annual | Uploads/month | Pages/month | Accounts / Clients | Seats |
|---|---|---:|---:|---:|---:|---|---:|
| Personal | Free | ₹0 | — | 2 | 50 | 1 financial account | 1 |
| Personal | Plus | ₹199 | ₹1,990 | 20 | 350 | 3 financial accounts | 1 |
| Personal | Pro | ₹349 | ₹3,490 | 40 | 800 | 6 financial accounts | 1 |
| CA | Free | ₹0 | — | 2 | 40 | 1 client | 1 |
| CA | Solo | ₹699 | ₹6,990 | 50 | 800 | 20 clients | 1 |
| CA | Practice | ₹1,799 | ₹17,990 | 200 | 3,000 | 75 clients | 5 |
| CA | Firm | ₹3,999 | ₹39,990 | 600 | 8,000 | 250 clients | 12 |
| CA | Enterprise | By agreement | By agreement | Agreed | Agreed | Agreed | Agreed |

Monthly allowances also apply to annual plans; unused pages don't roll over. User account data remains in place. Free capacity is not retroactively deducted from already stored documents. The sole platform administrator retains the separate existing unlimited-use exemption.

## Product and trust boundaries

Personal financial accounts represent the individual's own bank/card/wallet/investment groupings, not third-party client books. The CA-only ledger-mapping RPC is protected by `20261013090000_gate_ca_ledger_allocations.sql`; UI hiding is not the enforcement boundary. Client records, review queues, audit and INR Tally XML Payment/Receipt export are CA workflows. No QuickBooks/Xero direct connections, guaranteed 600+ bank templates, on-device/zero-cloud processing, or country-local hosting claims.

## Release controls

1. Changes to `billing_plans` and personal-account RPC caps have already been applied to Supabase through guarded migrations, after verifying zero active/pending paid subscriptions.
2. The repository migration `20261013115000_commercial_pricing_v2.sql` records the catalog and guarded RPC changes for reproducibility; it does **not** redefine the previously deployed ledger gate.
3. The pricing page reads the canonical Supabase catalog and shows paid offers for comparison only until Razorpay and legal onboarding are ready.
4. GitHub Actions minutes are exhausted. Verify every change with isolated Vercel previews, Next.js/TypeScript checks and database contract tests, without claiming a full GitHub Actions pass.
5. Prices and page pack profitability need measured real-statement OCR/AI costs before checkout is enabled. Enterprise terms require a separately agreed scope.

## Compliance and activation

The displayed price is not a tax invoice or promise of a specific GST treatment. Final checkout must present legal supplier identity, total charge/tax, renewal terms, refund/cancellation and customer rights. Existing paid customers, if introduced later, must not be silently repriced.
