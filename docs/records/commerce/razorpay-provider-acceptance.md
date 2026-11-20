# Razorpay payment and refund acceptance

**Current evidence, 21 October 2026:** Production live checkout is enabled, with ten active paid plans and five active PAYG packs. A real INR 19900 payment is captured and its six provider webhook receipts processed successfully. A delayed authentication event initially regressed the activated subscription to `authenticated`; the database handler now ignores authentication snapshots once a subscription has progressed beyond that initial stage. The affected subscription was restored using its captured payment and processed charge receipt. The authenticated production billing page now shows Plus, 20 uploads and 350 pages per UTC month, captured payment history, and the customer's existing renewal cancellation. Test Mode capture/full-refund reconciliation remains verified separately. Razorpay now reports that exact INR 199.00 payment settled in processed settlement `setl_TqTovS0N2JMeIR`; its October reconciliation report links the payment and settlement with `settled=true`. Receiving-bank credit is not independently observed. Live refund, an actual scheduled recurring renewal, provider-final cancellation at cycle end, and provider-level CA/PAYG acceptance remain unverified. See `docs/records/releases/pre-domain-launch-acceptance-2026-10-21.md` for the new read-only evidence. Do not copy provider secrets into repositories, logs or chat.

The supplied Razorpay setup screenshot requests a **test transaction**, explicitly using test keys with no real money charged. The onboarding button “I have done the transaction” is an acknowledgment, not payment evidence. Test credentials must be used with the isolated test checkout. They cannot complete the live checkout at bankverto.vercel.app.

Live activation controls and the operator workflow are documented in `docs/records/commerce/live-billing-activation-2026-10-17.md`. This document records acceptance evidence separately from availability.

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

## Historical test environment

- Preview: https://bankverto-web-git-codex-razorpay-ch-24a64c-formaexlabs-projects.vercel.app
- Separate database: `jqxxewugoesmeovcycti`; production is `efauuvcfhevoqwzuwhvo`.
- The historical test checkout used a separate processing bridge. Any new test checkout requires its own isolated Modal gateway.
- Preview `/api/billing/test-readiness` returned `testMode: true`, `keyMode: test`, API/webhook configured, provider reachable and bridge configured. This does not prove webhook delivery or catalog synchronization.
- The operator-provided test account now exists in the isolated database and was used as a normal customer. It was not promoted to admin. Production customer data and sessions were not copied into the test database.
- The isolated branch now includes the current unpaid-checkout recovery fix and refund-ordering database logic. Its test exception remains restricted to the exact Preview branch, project, database, processing host and test-key prefix. Do not merge sandbox configuration over production.

## Observed live capture and activation repair

- Live payment `pay_TpNQNsevoFAWrd`, order `order_Tp51l8FmlWoIU6`: provider API confirmed captured INR 19900 paise, no refunded amount, paid order with zero amount due.
- Subscription `sub_Tp51kTwt3qMzSS`: legitimate activated/charged receipts contained `status=active`. The authentication receipt arrived last, also with an active provider snapshot; mapping its event name to `authenticated` had removed the paid entitlement.
- Migration `20261018125426_prevent_subscription_auth_regression.sql` ignores the entire obsolete authentication snapshot for active, pending, halted, paused and terminal subscriptions. It preserves period dates, cancellation, metadata and the event watermark. The mutation remains service-only.
- Repair was restricted to the affected authenticated subscription, a matching captured payment at the catalog price, and its processed provider charge receipt. No charge, refund, new subscription or fabricated provider event was initiated.
- Verified after repair: effective Personal Plus entitlement and production customer billing page, 20 uploads/350 pages, captured payment, renewal cancelled, current period ending 2026-11-17 18:30 UTC. The cancellation choice was retained.
- Regression first reproduced the failure against the previous handler. The billing suite passed with the fix, covering late authentication with older/equal/newer timestamps after activation, pending/halted, pause/resume, cancellation request and cancelled/completed/expired states, plus existing refunds, idempotency and service permissions.

## Observed provider test run, 18 October 2026

The Test Mode webhook is enabled for all fourteen events offered by the dashboard. `subscription.expired` is understood by the application but was not offered as a selectable dashboard event. Its endpoint uses the dedicated test alias and an approved deployment-protection bypass; neither the bypass token nor signing secret belongs in this document. Invalid signatures returned 401; a correctly signed malformed body returned 400 without creating a billing record.

| Evidence | Observed result |
| --- | --- |
| Subscription | `sub_TpLGe4nv8id2Qg`, Personal Plus monthly, INR 19900 paise |
| Simulated renewal | `pay_TpLkPpKIRt1ohe`, order `order_TpLkOXJ5x3xanZ`, captured |
| Authorization event | `TpLnKPJtR34Iye`, processed without error |
| Capture event | `TpLnMiyBULJm2n`, processed without error |
| Order event | `TpLnNAHFxLtJjt`, processed without error |
| Subscription charge event | `TpLnOs9xFLUAsk`, processed at 2026-10-18 11:13:35 UTC without error |
| Customer entitlement | Billing showed Plus, 20 uploads and 350 pages per UTC month |
| Full refund | `rfnd_TpLpkB6udEhryt`, INR 19900 paise, provider status `processed` |
| Refund event | `TpLqN5iEx5IGzQ`, processed at 2026-10-18 11:16:48 UTC without error |
| Application refund | One payment row, status `refunded`, refund total 19900 paise and one refund ID; customer history showed refunded |
| Cancellation request | Customer used Cancel renewal; application persisted `cancel_at_period_end=true` and showed renewal cancelled while retaining the paid-period allowance |
| Independent provider API check | `providerLifecycleVerified=true`, `captureVerified=true`, `fullRefundVerified=true`; Preview deployment `dpl_734zJmi3zAKdZYrLGJL674gzMF8u` completed successfully |

The provider's Charge as success simulation initially reported a retry; its later capture and legitimate signed events are the evidence above. No successful event was fabricated. An earlier initial test payment, `pay_TpLLBQFYpuD1Z2`, occurred before this webhook was configured and has no corresponding application payment receipt; it is not counted as a reconciled capture. An earlier refund API attempt returned a provider 400; the verified refund above was subsequently issued against the reconciled renewal in the Test Mode dashboard.

The read-only verifier itself checks provider capture/refund evidence only. Application reconciliation and the simulated renewal were checked separately through actual signed receipts, database state and the customer billing page. This run does not establish a successful signed checkout callback, CA or PAYG provider acceptance, terminal cancellation, a live payment/refund, an actual scheduled renewal, settlement or recipient bank credit. Duplicate/out-of-order and PAYG reversal coverage remains synthetic SQL regression coverage until a separate provider run is completed.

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

