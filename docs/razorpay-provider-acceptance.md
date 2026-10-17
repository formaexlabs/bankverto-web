# Razorpay payment and refund acceptance

**Current evidence, 17 October 2026:** Production checkout is enabled by the operator's explicit instruction. Opening checkout and synchronizing plans passed. Production contains one unpaid `created` subscription, zero payment transactions and zero webhook receipts. The isolated test database contains zero accounts, subscriptions, payment transactions and webhook receipts. The connected Razorpay account returned zero payments and zero refunds; its connector mode was not independently established. Neither the test nor live payment/refund lifecycle has passed. Do not copy provider secrets into repositories, logs or chat.

The supplied Razorpay setup screenshot requests a **test transaction**, explicitly using test keys with no real money charged. The onboarding button “I have done the transaction” is an acknowledgment, not payment evidence. Test credentials must be used with the isolated test checkout. They cannot complete the live checkout at bankverto.vercel.app.

Live activation controls and the operator workflow are documented in `docs/live-billing-activation-2026-10-17.md`. This document records acceptance evidence separately from availability.

## Verified offline
- HMAC SHA-256 exact-body webhook signature and order/subscription checkout-signature validation.
- Tampering with a valid signed event or cross-matching payment/subscription IDs is rejected.
- Test-mode Razorpay identifiers cannot activate the production billing catalog.
- SQL contract retains webhook-event idempotency, payment amount validation and PAYG refund reversal.
- Run: `node tests/razorpay-release-gate.mjs`.

## Existing Standard Checkout integration
- Stack: Next.js App Router, React and TypeScript. The integration uses native server-side fetch and Node crypto; no additional Razorpay SDK is required.
- PAYG orders: `POST /api/billing/create-payg-order`. The authenticated user selects a catalog pack; the server determines the amount in INR paise and validates workspace access. The provider helper rejects fractional, unsafe or sub-100-paise amounts before making any request.
- Subscriptions: `POST /api/billing/create-subscription`. Recurring plans retain the subscription-based Checkout flow rather than being replaced by one-time orders.
- Client: `app/pricing/PricingCheckout.tsx` uses `lib/razorpay-checkout.ts` for on-demand script loading, a 15-second load timeout, failure/cancellation handling and success/dismiss race protection. An immediate in-flight guard blocks competing clicks before React rerenders.
- Verification: `POST /api/billing/verify-checkout`. The original server-created IDs are verified against user-owned database records with timing-safe HMAC comparison. Missing server secrets return a safe 503. Order verification records authorization only; captured-payment webhooks remain authoritative for entitlement changes.
- The checkout key ID comes from the authenticated server response. Never put the API secret or webhook signing secret in a `NEXT_PUBLIC_*` variable.
- Run `npm ci`, `npm run test:billing` and `node tests/razorpay-release-gate.mjs`. These checks use synthetic fixtures and make no provider payments.
- In the isolated test deployment, start from the Personal/CA upgrade pages or a paid CA workspace's PAYG page. Verify failed and dismissed checkouts release the button, repeat clicks create one request, and the correct workspace receives entitlements only after valid provider events. If confirmation is pending, check Billing before trying another payment.
- Keep `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` in the matching environment's secret manager or a gitignored `.env.local`. Regenerate any key pair whose secret was pasted into chat or another shared location before testing.

## Provider acceptance requires isolated TEST environment
1. Create Razorpay *Test Mode* key pair and separate webhook signing secret; store only in **Vercel Preview** environment. Use a separate test Supabase project/catalog (not production) and nonproduction processing bridge.
2. Configure the test endpoint and supported Razorpay webhook events in the test account; never aim test webhooks at Bankverto's production database.
3. Synchronize **test** plans into the isolated test catalog only. Production `/api/billing/sync-plans` accepts only live keys; never use it to synchronize test IDs.
4. Create synthetic CA customer, subscribe to Solo, simulate payment through Razorpay's documented test instruments and capture authenticated/activated/charged events.
5. Verify: subscription status changes only after legitimate provider events, invoice/payment amount in paise equals plan amount, currency INR, entitlement effective before/after billing period, retry and duplicate event delivers exactly one payment/credit, wrong signatures produce HTTP 401 and no state changes.
6. Simulate PAYG pack purchase, partial/full refund, cancellation at period end, webhook out-of-order events and renewal. Ensure plan/credit balance and historical ledger are correct; no double credits after replay.
7. Review test webhook delivery logs and test payment IDs; redact any credentials.
8. Record actual payment/refund IDs, provider mode, expected amount, processed webhook IDs and resulting ledger/entitlement state. Report test acceptance and live acceptance separately. Never infer a real charge, bank credit, settlement or recurring renewal from a sandbox result.

## Ready test environment

- Preview: https://bankverto-web-git-codex-razorpay-ch-24a64c-formaexlabs-projects.vercel.app
- Separate database: `jqxxewugoesmeovcycti`; production is `efauuvcfhevoqwzuwhvo`.
- Test-only processing bridge: `bankverto-processing-test-formaexlabs-projects.vercel.app`.
- Preview `/api/billing/test-readiness` returned `testMode: true`, `keyMode: test`, API/webhook configured, provider reachable and bridge configured. This does not prove webhook delivery or catalog synchronization.
- The preview currently has no account. The operator must create a test account and accept its terms, then sign in. Production credentials/accounts do not automatically exist in the separate database. Do not manufacture a session, promote another account or copy production customer data.
- The existing preview is an earlier test branch. Before claiming acceptance of the current release, carry the latest billing fixes and database refund-ordering migration into that isolated branch/project and verify again. Do not merge the older sandbox configuration over production.

## Repeatable read-only provider check

In the matching trusted server environment, with `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` already present in the secret manager:

```sh
node scripts/verify-razorpay-lifecycle.mjs test pay_REPLACE_WITH_ACTUAL_ID 19900
```

Replace the expected amount with the **actual checkout amount in INR paise**, taken from the server catalog, and use `live` only when checking a separately authorized live transaction. The example does not initiate a payment. No credentials belong in command arguments or output.

The script makes GET requests only. It validates mode against the credential prefix, exact payment ID/amount/currency, captured state, every refund's payment/currency/amount/status, unique refund IDs, pagination completeness and full processed refund total. An authorized payment, a requested/pending refund or a partial refund cannot pass the full lifecycle check. Redirects are refused and provider error bodies are not printed. Exit codes: `0` provider capture and full refund verified; `2` valid but incomplete evidence; `1` invalid input, inconsistent evidence or provider failure.

The report deliberately leaves application reconciliation, settlement and recurring renewal `not_checked`. A provider result is only one part of acceptance:

| Check | Required evidence |
| --- | --- |
| Checkout | Correct environment, catalog amount, successful signed callback tied to the stored order/subscription ID |
| Capture | Matching provider payment captured; matching Bankverto payment row and processed capture/charge webhook |
| Entitlement | Correct account/workspace receives its plan or PAYG credit exactly once |
| Refund | Owner approves and initiates refund; provider reports processed; matching `refund.processed` receipt and local refunded amount/status |
| PAYG reversal | Full refund reverses only previously granted purchase credits, once; partial refund remains flagged for manual review |
| Subscription | Refund does not imply cancellation; explicitly inspect mandate/cancellation and any next charge |
| Live money | Separately authorized real payment and refund, followed by recipient bank confirmation; test mode does not establish this |

Use `tests/db/billing-lifecycle.mjs` for synthetic duplicate, out-of-order, partial/full refund and permission regressions. Never post fabricated successful events to production as acceptance evidence. Actual provider delivery and database receipts must be observed after the operator completes checkout and refund initiation.

Razorpay Test Mode does not collect live funds; a production live payment/refund also requires separate deliberate approval. A successful mocked/offline signature suite does **not** mean real checkout/webhook reconciliation has passed.

Documentation: https://razorpay.com/docs/payments/payments/test-card-upi/ and https://razorpay.com/docs/webhooks/.

