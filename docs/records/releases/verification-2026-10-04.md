# Verification — October 4, 2026

## Changes

- Protect Accounts, Budgets, Reports and Subscriptions alongside the existing application routes.
- Keep validated local destinations through login/signup and auth callbacks, including CA invitation tokens. Reject external destinations.
- Mark private application/API responses and refreshed-cookie responses as no-store, and exclude static assets from session checks.
- Mount one active navigation component in the persistent shell; suppress hidden page duplicates and their data requests.
- Make cookie preferences reachable from the public footer and tolerate malformed consent/workspace cookies.
- Route accepted CA invitations into their actual workspace with retryable network errors.
- Validate real calendar dates in Money Assistant requests.
- Align the backend assistant fallback with exact inflow/outflow/spending semantics; redact merchant text without changing monetary strings and handle malformed provider responses.
- Update vulnerable Python pins, remove pytest from the production image dependencies, and synchronize backend release version 0.11.23.

## Verified

- 232 Python processing and assistant tests.
- 136 database checks in the isolated PGlite suite.
- Existing web export, billing, deletion, settings/session, quota, processing-status and mobile/database contracts.
- New safe routing destination tests.
- Production Next.js build and typecheck.
- All 142 static internal links resolve across 43 application page routes.
- Seven-page uploaded yearly statement: 129 extracted transactions; opening balance, closing balance and net movement all reconcile exactly. Extraction uses OpenDataLoader structured output. This verifies this sample, not universal statement accuracy.
- Current dependency audits: no known vulnerabilities in npm production dependencies or the resolved Python production requirements.
- Live Supabase: all public tables have RLS; statement and export buckets are private; performance advisor has only unused-index INFO findings.
- Before this release, both production deployments matched their GitHub main commits and backend health reported required, configured AI enrichment.

## Remaining verification and activation

- Paid Razorpay plans are currently inactive. Provider plan synchronization and live one-time/recurring/PAYG payment tests remain deferred.
- Confirm operator legal identity, public privacy contact, retention periods, processor contracts and transfer safeguards; implementation changes are not legal certification.
- Supabase warns about intentionally exposed authenticated SECURITY DEFINER RPCs and disabled leaked-password protection. Existing isolation tests cover representative authorization paths; this is not a formal security certification.
- Visual mobile/tablet and signed-in end-to-end browser verification remains incomplete: the local browser binary download is unavailable in this environment.
- Sustained workload testing and current live NIM success/rate-limit behavior have not been measured against new user jobs. Do not reprocess customer statements automatically.
- Obsolete deployment deletion and CDN cache purge require Vercel dashboard/CLI capabilities not present in the connected API tools. Preserve active aliases and one rollback per project.

## License decisions

The supplied Neue Corp archive says Personal Use Only. It has not been installed on the commercial website. Existing system-font typography is retained. The OpenDataLoader source archive includes Apache-2.0 licensing and third-party notices; its upstream implementation has not been copied wholesale into the application.
