# Bankverto pricing redesign — decision draft (not active)

**Status:** Proposed, NOT a billing catalog, subscription or Razorpay change. Checkout remains disabled. Do not describe this document as a live customer entitlement.

## Positioning and commercialization
- Keep Personal Finance for one person's own bank, cash, card and investment accounts.
- Position CA as the commercial product: authorised client statements, source-backed exception review, client-scoped reconciliation, controlled ledger mapping and tested Tally-compatible vouchers.
- A Personal "financial account" is **not** a client record. Account names are user editable and can never be used as proof of identity or ownership. Enforce accounting capabilities by workspace family and server/database entitlements, not UI-only checks or intrusive statement scans.
- Do not promise local/on-device processing, zero-cloud handling, support for 600+ banks, complete Tally import success, direct QuickBooks/Xero connectivity, SSO or guaranteed country-local AI processing without verified implementation and legal approvals.
- TallyPrime can import voucher files through its separate XML/JSON workflows, but its native bank-statement import does not support PDF-converted CSV/Excel. Validate the generated XML against an actual Tally company backup for different voucher and ledger cases.

## Suggested catalogue for approval (INR, monthly)
| Family | Tier | Price | Monthly uploads | Monthly pages | Financial accounts | Clients | Seats | Primary value |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Personal | Free | ₹0 | 3 | 60 | 1 | none | 1 | personal extraction, reviewed transactions, CSV |
| Personal | Plus | ₹149 | 15 | 300 | 3 | none | 1 | spending analytics, budgets, recurring insights, Excel |
| Personal | Pro | ₹349 | 35 | 750 | 6 | none | 1 | longer history, cash flow, selected reports |
| CA | Free | ₹0 | 3 | 60 | n/a | 2 | 1 | evaluate client separation, extraction and basic review |
| CA | Solo | ₹999 | page-limited | 900 | n/a | 15 | 1 | custom rules, ledger mapping, audited Tally XML |
| CA | Practice | ₹2,499 | page-limited | 3,000 | n/a | 50 | 3 | multi-client queue, bulk review, advanced reconciliation |
| CA | Firm | ₹5,999 | page-limited | 8,000 | n/a | 150 | 8 | high-volume review, scheduled exports, reporting |
| CA | Enterprise | Quote | negotiated | negotiated | n/a | negotiated | negotiated | custom capacity contract only |

Annual option: approximately ten times monthly (two months discount) subject to cash flow and Razorpay renewal terms. The page packs must have explicit price, validity and no silent expiry/rollover guarantees; page economics require measured OCR, storage and Cloudflare neuron costs.

## Reasons
- Existing Personal Pro advertises 20,000 pages for ₹399; CA Solo advertises only 2,000 for ₹799. That invites capacity arbitrage, regardless of which product creates the value.
- The product's differentiated capability is **verified bookkeeping workflow**, not unlimited OCR pages. Avoid funding loss-making document processing from low-priced individual plans.
- Free tiers are proof-of-value, not 500-page monthly processing pipelines.
- Current Tally XML is gated in CA Solo and requires bank-ledger/company names and review; do not advertise it as automatic zero-touch integration.
- The business case for seasonality is plausible, but not a substitute for measured conversion, willingness-to-pay and retention.

## Rollout rules
1. First fix server + database feature bypasses (ledger mapping on Personal and CA Free), verify no client-account cross-tenant access.
2. Collect page/job costs and a labelled real-bank acceptance corpus. Estimate pricing gross margin in a pessimistic 90th-percentile statement scenario before selecting launch quotas.
3. Obtain explicit approval for numbers and feature matrix. Current and previously purchased entitlements must be grandfathered or migrated with clear notice and an opt-in where required; do not silently downgrade paid users.
4. Only then migrate canonical billing_plans, plan_feature_entitlements, effective limits, page packs, annual parity and the pricing UI **atomically**, with PGlite and Vercel previews.
5. Keep Razorpay checkout disabled until provider integration, business onboarding, legal disclosures, refunds, renewals and cross-service webhook verification are complete.
6. Keep both GitHub repositories private, retain CI definitions and stop needless Actions retries until the free minutes reset. Use Vercel previews, local/PGlite tests and backend container pytest, but do not claim these replace GitHub Actions.

## Product priorities
1. Reconciliation completeness proof: beginning + credits - debits = ending, no silent dropped rows; display exceptions and source evidence.
2. Tested Tally import compatibility, voucher ledger masters and explicit review blockers. Don't claim Busy export support until independently tested.
3. Client-scoped ledger rule reuse and multi-line UPI counterparty extraction with traceable provenance.
4. Privacy and trust: clear external provider disclosure in policy, minimum model data sent, RLS, secure deletion; client-local mode only after separately audited actual implementation.
