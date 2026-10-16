# Razorpay test-payment release gate (not yet executed against provider)

**Release gate:** Paid checkout must stay disabled until provider acceptance and production readiness pass. Check the private admin readiness panel for current credentials, webhook and catalog status. Do not copy real provider secrets into repositories, logs or chat.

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
3. Synchronize **test** plans into the isolated test catalog only. Production `/api/billing/sync-plans` accepts only live keys and must remain disabled.
4. Create synthetic CA customer, subscribe to Solo, simulate payment through Razorpay's documented test instruments and capture authenticated/activated/charged events.
5. Verify: subscription status changes only after legitimate provider events, invoice/payment amount in paise equals plan amount, currency INR, entitlement effective before/after billing period, retry and duplicate event delivers exactly one payment/credit, wrong signatures produce HTTP 401 and no state changes.
6. Simulate PAYG pack purchase, partial/full refund, cancellation at period end, webhook out-of-order events and renewal. Ensure plan/credit balance and historical ledger are correct; no double credits after replay.
7. Review test webhook delivery logs and test payment IDs; redact any credentials.
8. Only after legal supplier details, production provider credentials, privacy/security operations and real provider test acceptance should **live catalog activation** be considered.

Razorpay Test Mode does not collect live funds; a production live payment/refund also requires separate deliberate approval. A successful mocked/offline signature suite does **not** mean real checkout/webhook reconciliation has passed.

Documentation: https://razorpay.com/docs/payments/payments/test-card-upi/ and https://razorpay.com/docs/webhooks/.
