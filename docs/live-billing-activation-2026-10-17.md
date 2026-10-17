# Live checkout activation, 17 October 2026

The operator explicitly requested live payments on the existing production setup and instructed that missing supplier/operational records be kept separate from technical activation. No supplier, hosting, AI-provider or security confirmation is marked true by this change. Existing public contact and policy pages remain in place.

## Checkout controls

`liveBillingReadiness()` requires the Production deployment, an explicit `BANKVERTO_LIVE_CHECKOUT_ENABLED=true`, live-mode Razorpay credentials, a webhook signing secret and the HTTPS authenticated processing bridge. Preview and development deployments cannot create live checkouts even if a live key is accidentally present. Both API routes and Personal/CA pricing use the same check. Set the switch false and redeploy to stop new purchases and plan changes. Cancellation, checkout verification and webhook reconciliation remain available so an existing payment is not stranded by that switch.

The owner-only activation route verifies provider connectivity, statement-processing availability, exact plan prices/intervals and all expected provider IDs before activating the database catalog. Missing operator disclosures remain factual admin records, not a fabricated successful attestation.

## Explicit operator command

`scripts/sync-live-billing.mjs --activate` can be invoked in the trusted Production server/build environment with `BANKVERTO_BILLING_SYNC_ACTOR_ID` set to the independently verified sole platform owner's ID. Run Node with `--experimental-strip-types`. This script is not in prebuild or the normal build command.

The command verifies the expected production database and processing host, authenticates live provider keys, checks processing health and tests webhook signature rejection/validation with malformed events that cannot create billing records. The bridge independently checks the actor's owner role. It reads only the public plan catalog, reuses provider plans by Bankverto code, rejects conflicting prices/intervals and verifies new plan terms before saving their IDs. It activates only after all ten plans are synchronized, then verifies ten active plans and five active packs. An interrupted run is recoverable using the same provider plan codes.

This creates reusable provider plan definitions and activates catalog availability. It does not create customer subscriptions/orders, charge money, issue refunds or send support messages. Any live payment still requires the customer's checkout authorization.

## Support and refund handling

The existing owner support inbox provides request deadlines, immutable replies and ticket status changes. Refund requests are reviewed manually; a support response does not itself send money. Actual refunds use the approved Razorpay workflow and existing refund webhooks reconcile payment records and PAYG credits. The signed-in browser was observed on a non-admin business-email account; its permissions were not elevated to activate payments or read owner support tickets.

Live end-to-end payment settlement, mandate renewal and actual refund-provider delivery require an authorized transaction and must not be claimed passed solely from offline tests, catalog synchronization or an open checkout modal.
