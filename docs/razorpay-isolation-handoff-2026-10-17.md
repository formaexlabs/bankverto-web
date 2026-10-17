# Razorpay isolation and verification handoff — 17 October 2026

## Release state
PR #117 remains a draft on `codex/razorpay-checkout-completion`. Runtime changes are not merged or deployed to production. Production web remains commit `62d2aaebe976e289f0717f37d32e6762dac89578`, deployment `dpl_CnVmmQFeMCjMz7Bs9W698F9btLdB`; its homepage returned HTTP 200. Production has 10 paid plans, zero active paid plans and zero linked Razorpay plan IDs.

## Code verification completed
The complete 595-file PR source was checked against GitHub blob hashes before testing. The full prebuild exposed a missing module override in `tests/workspace-upgrades.cjs`: the rendered pricing component imports the new checkout helper. Commit `311165259254098acd3ebc5eb3e92949798f54a2` loads the actual helper in that test harness.

- Full `npm run build`, including all existing prebuild gates, exited 0; production compilation and application TypeScript checks passed.
- A separate `npm run typecheck` passed.
- Focused ESLint passed with zero errors and two existing pricing hydration/navigation warnings.
- Built application startup passed using an explicit loopback hostname.
- Synthetic local smoke: homepage and Terms returned 200; unauthenticated subscription, PAYG and checkout-verification POSTs returned 401; an unsigned webhook returned 401.
- Checkout/HMAC, webhook contract, release gate and rendered Personal/CA workspace-upgrade tests passed. These are offline/synthetic checks, not provider-payment acceptance.
- GitHub Actions minutes remain exhausted; commits use [skip ci]. No claim is made that Actions ran.

## Isolated Preview
Deployment `dpl_FN7ePTEYbDDn656bxd7MFAht5mVN` is READY at commit `3111652`.

Stable URL:
https://bankverto-web-git-codex-razorpay-ch-24a64c-formaexlabs-projects.vercel.app

The Preview pricing page returned HTTP 200. The first attempt was canceled by the existing production-only Ignored Build Step. The successful deployment supplied `commandForIgnoringBuildStep: exit 1` as a deployment setting; production source and aliases were not promoted.

Branch-scoped Preview overrides now include:
- `NEXT_PUBLIC_SUPABASE_URL`: isolated project `jqxxewugoesmeovcycti`.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: that project's enabled publishable key.
- `NEXT_PUBLIC_APP_URL`: the stable Preview URL above.
- `PROCESSING_API_URL` and `PROCESSING_SHARED_SECRET`: deliberately empty, so the test branch cannot inherit a production billing bridge.
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`: previously stored sensitive values are present on this branch only. Their contents and API validity were not read or verified.
- `RAZORPAY_WEBHOOK_SECRET`: still absent.

Do not aim test webhooks at the production database or copy production bridge secrets into Preview.

## Test database restoration
The test project initially contained only the first 11 historical migrations, obsolete prices and no CA Free plan. Its auth user count was zero.

Restoration used production's recorded migration SQL as schema source, without copying customer rows, documents, transactions or credentials. The remaining 156 historical migration records were restored in ordered batches. The repository's CA collaboration tables were also restored. Explicit statement separators were required because some historical stored definitions lack trailing semicolons.

Adaptations:
- Omitted grants for the absent legacy platform `public.rls_auto_enable()` helper; application tables explicitly enable RLS.
- Restored the service-only `activate_billing_catalog_after_provider_sync()` function from its current production definition; its body was not present in recorded application migrations.
- Matched production privileges for `enforce_monthly_upload_limit()`, `enforce_ca_seat_insert()` and `get_effective_personal_entitlements(uuid)`. Trigger helpers cannot be executed directly by API roles; personal entitlements retain their identity check.
- Installed and verified the active daily security-retention cron, `17 3 * * *`. The earlier deferral is resolved.
- Explicitly disabled test paid plans, enterprise and PAYG packs after historical migrations.

Verified final state:
- 50 public tables; all have RLS enabled.
- Zero auth users; no production customer data copied.
- Both free plans present; current commercial prices match production.
- Zero active paid plans and zero active PAYG packs.
- No anonymous SECURITY DEFINER execution warnings and no mutable search-path warnings.
- 58 authenticated SECURITY DEFINER advisories remain, matching production's intended callable surface. This is an advisory comparison, not certification that every function's business behavior has passed live acceptance.
- Five INFO findings are deny-by-default internal tables with RLS and no client policies.

## Remaining sequence
1. Sign in to the open Supabase dashboard. Its sign-in wall blocks access to the isolated backend's server credential. The connected Supabase API exposes publishable keys, not the backend service credential.
2. Configure `bankverto-processing-test` with its own test Supabase URL and server credential; generate a distinct shared bridge secret and scope the matching web value to the Preview branch. Deploy and verify the bridge before enabling purchases.
3. Verify the stored Razorpay key pair is Test Mode and valid. The dashboard is signed in and was switched to Test Mode; this does not establish what values are stored in Vercel.
4. Provide an explicit isolated-test plan-sync/activation path. The existing `/api/billing/sync-plans` intentionally requires live keys and launch readiness; do not weaken the production gate or fabricate commercial/legal confirmations.
5. Configure a Test Mode webhook and matching server-only signing secret. The dashboard's Test Mode webhook list is empty. Use the isolated Preview endpoint `/api/billing/webhook` and the supported events in `lib/razorpay.ts`. Preview deployment protection must permit genuine provider delivery without disabling protection for unrelated routes.
6. Create synthetic test identities and workspaces, then exercise Personal/CA subscription authorization, activation, renewal/cancellation, PAYG capture, replay, failure and partial/full refund reconciliation. Check ownership and exact entitlement changes; offline HMAC tests are not a substitute.
7. Only after provider acceptance and genuine production supplier/operational readiness should the PR be released and live catalog activation considered. No live charge, refund, or paid-plan activation was performed.

Do not paste API secrets into chat or commit them to the repository.
