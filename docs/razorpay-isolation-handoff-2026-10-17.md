# Razorpay acceptance handoff — 17 October 2026

## Current release state

PR #117 remains a draft on `codex/razorpay-checkout-completion`. Latest deployed web test code: `1b3fa4da0c55fa9fb5740537239eabc2efba619b`, READY deployment `dpl_5ZaVEQJPbTpieMjkaujb8pmF4zgE`.

Preview: https://bankverto-web-git-codex-razorpay-ch-24a64c-formaexlabs-projects.vercel.app

Production web is still `62d2aaebe976e289f0717f37d32e6762dac89578`, deployment `dpl_CnVmmQFeMCjMz7Bs9W698F9btLdB`. Production processing remains `c21d6d3709b3f0e72141ece4c009a5416f5c0b1c`. No production merge, promotion, database mutation, real charge or refund was performed.

## Completed after Supabase sign-in

- Read the isolated project's existing backend credential through its dashboard and verified its JWT role is service_role and its project reference is jqxxewugoesmeovcycti. Stored it only in the separate Vercel test backend.
- Configured a unique shared bridge secret, the matching branch-scoped web configuration and a new test-only webhook signing secret. Secrets were not committed or printed in reports.
- Deployed a billing-only native FastAPI service that reuses app/billing_bridge.py. Its separate branch is deployment-only and MUST NOT replace or merge into the OCR production entrypoint:
  https://github.com/formaexlabs/bankverto-processing/tree/codex/razorpay-test-bridge
- Latest backend code: dd0022dea4e308e53b53ad0cf08324f3071ea9bb. READY deployment: dpl_mtN94nykgRfaamKw7RXnYSB6oVBX.
- Backend URL used by the web Preview:
  https://bankverto-processing-test-formaexlabs-projects.vercel.app
- Backend startup refuses any database except the isolated test project and any Vercel project except bankverto-processing-test.
- The backend's production target denotes the primary deployment of this separate TEST project, not Bankverto's customer-facing processing project.
- A test-backend-only deployment-protection credential supports authenticated web-to-bridge calls; the normal bridge bearer authentication and ownership checks remain in place.
- Added paidCheckoutReadiness and isolatedBillingTestMode. The sandbox exception requires the explicit flag, Preview environment, exact web project, exact acceptance branch, exact test database, exact test backend, Test Mode key ID and a bridge secret. Incorrect scope fails closed. paidLaunchReadiness still reports actual production supplier/operational readiness independently.
- Test-mode plan synchronization now uses the existing admin endpoint only inside that isolated scope. Production synchronization retains its live-key requirement.
- Test payment pages display that no real money is charged.
- Added nonsecret GET /api/billing/test-readiness, which returns 404 outside the isolated scope.

## Verification evidence

- Existing backend billing bridge suite: 9 tests passed.
- New isolation tests passed: production and incorrect branch/project/database/backend/key configurations fail closed; admin-only test plan synchronization; scoped platform credential forwarding.
- Existing billing/HMAC/webhook, Indian policy/launch-gate and rendered Personal/CA workspace-upgrade checks passed.
- Full Vercel web builds passed and both latest deployments are READY.
- Runtime test-readiness response: testMode=true, keyMode=test, apiConfigured=true, webhookConfigured=true, providerReachable=true, bridgeConfigured=true.
- Runtime backend health: HTTP 200, ok=true, databaseReady=true. This performs a bounded read against the test catalog.
- These readiness results do not prove a Razorpay webhook was created or any payment lifecycle passed.
- The unused temporary web-project automation credential was revoked. Attempts to revoke the two explicitly created short-lived deployment share links returned that those links no longer exist.

## Test database restoration from the preceding pass

The database was restored from the initial schema and production's remaining 156 recorded migration SQL entries, without copying production customer data. Both free plans and current commercial pricing are present. All 50 public tables have RLS. Legacy function ACLs were matched to production; anonymous SECURITY DEFINER and mutable-search-path advisories were eliminated. The 58 authenticated-function advisories and five deny-by-default table INFO findings remain; this is not a certification of every function.

The service-only catalog activation function was restored from its current production definition. The daily 03:17 UTC security-retention cron is active. Missing legacy platform rls_auto_enable grants were omitted.

Latest test database query: zero auth users, zero provider-linked plans, zero active paid plans and zero active PAYG packs. Historical catalog enablement was explicitly turned off after restoration.

## Outstanding acceptance work

1. Recover interactive browser/terminal execution. Both stopped responding during this pass; read-only connectors remained available. Supabase sign-in is COMPLETE and is no longer the blocker.
2. Create labeled synthetic test identities/workspaces, bind the sole test admin to the user's identity, and exercise authentication/RLS across two users.
3. Synchronize Test Mode Personal and CA plans into the isolated catalog using the protected admin route. No provider plan creation or catalog activation has occurred yet.
4. Save the Razorpay TEST webhook and verify genuine delivery through deployment protection. The dashboard remained in Test Mode with an unsaved webhook setup form. The signing secret exists in Preview; the provider webhook does not.
5. Run subscription authorization/activation/renewal/cancellation, PAYG capture, duplicate/out-of-order webhook, wrong-signature and partial/full refund tests. Verify exact amounts, ownership, entitlement changes and replay idempotency. NONE of these real-provider lifecycle tests is marked passed.
6. Recheck production supplier disclosures, hosting/processing permissions and operations before considering live launch. Do not fabricate readiness confirmations or weaken production gates.
7. Release/merge only after acceptance. GitHub Actions minutes remain exhausted; the commits use [skip ci], and Vercel prebuild/build gates provide the current build evidence.

Do not paste secrets into chat, add them to public client variables or commit them to source.
