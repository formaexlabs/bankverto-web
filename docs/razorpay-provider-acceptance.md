# Razorpay test-payment release gate (not yet executed against provider)

**Production state:** Paid checkout stays disabled. Live Web environment has no server API secret or webhook signing secret; pricing/catalog has no active paid plans or Razorpay plan IDs. Do not copy real provider secrets into repositories, logs or chat.

## Verified offline
- HMAC SHA-256 exact-body webhook signature and order/subscription checkout-signature validation.
- Tampering with a valid signed event or cross-matching payment/subscription IDs is rejected.
- Test-mode Razorpay identifiers cannot activate the production billing catalog.
- SQL contract retains webhook-event idempotency, payment amount validation and PAYG refund reversal.
- Run: `node tests/razorpay-release-gate.mjs`.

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
