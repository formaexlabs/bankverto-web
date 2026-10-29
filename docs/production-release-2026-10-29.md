# Production release — 29 October 2026

Dakshil explicitly authorized merging both drafts and deploying this pass, using
local verification in place of paid GitHub Actions. GitHub billing/spending limits
are not a release prerequisite for this authorized deployment. No paid runner or
new test project was created.

Local acceptance: 1,884 Python tests pass; all 24 web test scripts pass; Node 22
production build, complete prebuild, TypeScript and zero-warning ESLint pass.
Published source trees were compared with the locally validated trees. Both
Dockerfiles are identical and include offline regressions; a local Docker/container
build and a disposable empty PostgreSQL replay remain unperformed limitations.

All five additive migrations are applied. Four retain their CLI-created canonical
IDs; diagnostics uses the actual connected-tool version `20261029054201`. The
remaining four SQL/history entries committed atomically through the authorized
SQL Editor after the tool's expired confirmation-session error. Existing applied
IDs and frozen histories are unchanged. All five stored SQL bodies match the
reviewed files after normalizing the SQL Editor Windows CRLF line endings. See database/README.md for the fallback.
Post-migration checks confirm RLS on all three new tables and no anon/authenticated
execute on service-only backoff, cleanup or draft-save functions. The four new
user-facing definer RPCs retain their explicit current-authority checks. Advisors
therefore show 62 intended authenticated definers, six intentional service-only
no-policy tables and the pre-existing Free-plan leaked-password limitation.

Deploy web first, then processing. Keep `BANKVERTO_PARTIAL_SALVAGE` unset/OFF;
its explicit enablement approval remains separate. No customer fixture, payment,
SMTP delivery test or paid capacity exhaustion is part of release verification.
Real-bank corpus certification, broader PDF/scanned salvage, signed-in checkout
acceptance and Cloudflare dashboard checks remain outside the proven result.

Rollback: unset salvage if ever enabled, then redeploy the preceding application
revisions. Preserve additive schema, consent receipts, audit records, applied
history and financial transactions. The rotated cron secret is current configuration
and is picked up by the next production deployment.
