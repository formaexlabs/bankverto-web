# Full-stack source and content audit — 15 October 2026

The paired processing change fixes a missing merchant-memory argument, a
zero-progress page admission rule, manual handling of transient AI errors, and
missing post-success source deletion. See the processing repository's matching
audit for the synthetic reproductions and worker architecture.

## Content and application review

Reviewed 51 page entry points, including three retired-feature stubs. Grouped
coverage: public home/pricing/authentication; Terms, Privacy, Refunds, Cookies and
Support; Personal overview/accounts/statements/transactions/analytics/reports,
budgets/subscriptions/assistant/merchant memory/settings/billing/upgrade; CA
overview/clients/documents/upload/review/reconciliation/invoices/rules/ledger,
reports/audit/settings/billing/upgrade/support/portal; workspace selection and
creation; sole-owner administration and format coverage.

Changed claims that conflicted with actual behavior:

- Home, upload, statement and source-review copy now directs users to keep their
  own original. Completed originals are no longer offered as downloads/previews.
- Terms and Privacy are versioned 15 October; signup and upload evidence use the
  corresponding database versions, with a bounded previous-version rollout.
- Privacy distinguishes extracted-record retention, temporary failed-job
  recovery, object deletion, retry failures and provider backup limitations.
- Pricing no longer markets staff-seat expansion when team management is retired.
- The CA invoice candidate loader now aborts superseded requests, clears stale
  candidates and ends loading when the newly selected invoice is already matched.
- Reformatted the legal pages and source-review component, corrected JSX lint
  failures and removed the obsolete completed-source certification endpoint in
  the paired backend. Historical migrations/reports remain historical records.

Paid checkout remains gated. No bank-format coverage guarantee, certification,
provider permission, legal identity or hosting approval was fabricated. The
supplied Neue Corp archive is personal-use-only; the existing open-font system
was retained. Supplied obsolete AWS/NVIDIA instructions were not reintroduced.

## Validation evidence

| Check | Result |
|---|---|
| Frontend test files | 60 passed, none skipped |
| Database integration/security checks | 459 passed in isolated PGlite |
| Backend Python suite | 993 passed |
| TypeScript / production build | Passed on Next.js 16.4.1 |
| Production dependency audit | Zero known vulnerabilities after updates |
| ESLint | Zero errors; existing hook/image/navigation advisories remain |
| Real OCR regression | 12 exact scans plus one required safe rejection |
| Local public HTTP smoke | Home/legal/login return 200; revised Terms/Privacy visible |
| Anonymous application routes | Redirect to login; `/admin` returns 404 |
| Unauthenticated cleanup cron | Returns 401 |

Production catalog metadata shows 110 SECURITY DEFINER functions, none
anonymous-executable, 58 authenticated-executable. The advisory is an exposure
review requirement rather than proof that every function is unsafe. All 58
definitions contain an identity or scoped-authorization dependency; offline
role, quota, invoice, accounting and owner-boundary tests exercise the relevant
flows. This is not a claim of exhaustive live penetration testing of every RPC.
New deletion RPCs are service-only and covered by negative-access tests.

## Deployment dependencies and remaining acceptance

Apply `20261015052233_successful_statement_source_cleanup.sql` once to the shared
database before deploying either repository. Apply the paired policy-version
migration before serving the revised signup/upload versions. Deploy processing
0.12.30, then the web update. The worker performs immediate post-commit cleanup;
the authenticated daily source-cleanup cron is a recovery backstop. Verify
`CRON_SECRET` is configured on the web project and matches the existing cron
authorization arrangement. Storage deletions always use the Storage API.

Live queue/provider tests and authenticated owner/staff/client phone/tablet visual
walkthroughs remain separate acceptance steps. A production metadata snapshot
had no document or job rows, so historical uploads could not be reconciled from
that snapshot. Two unreferenced Storage objects were observed without reading
their contents; the cleanup sweep handles expired orphans. No customer statement
was used, and no GitHub Actions reruns were requested.
