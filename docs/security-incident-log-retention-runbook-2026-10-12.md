# Security operations and incident response — 12 October 2026

Internal operator runbook; not a legal-compliance certificate.

## Evidence and data minimization
The sole admin owns security operations. Supabase application data is in India (ap-south-1). A private platform_security_events table records only selected job-failure, password-required, recovery and CA membership/role-change events. Entries contain timestamps, predefined event kinds, and internal UUID references; never log source statements, narration, account details, credentials, IPs, personal messages, AI prompts or raw payment credentials.

Database RLS restricts event reads and writes. Admin gets counts only through the authenticated owner-only get_platform_security_summary RPC. An in-database Cron schedule deletes these application events after 190 days (180 days plus 10 days' margin), and each run is auditable in cron.job_run_details. This system does not recover or backfill old records. Existing audit_logs track financial workflows separately.

**Important:** CERT-In 2022 directions describe 180-day retention of ICT logs within Indian jurisdiction for covered entities. The new event table is a partial application log, **not** proof of retention of all Vercel, Supabase hosting, Cloudflare, network or GitHub system logs. Vercel runtime/hosting locations and provider retention remain an unverified external dependency; do not claim full compliance without verification. Database storage limits and Free plan lifecycle also apply.

Official direction: https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf

## Weekly operator checklist
1. Sign into Admin: inspect total/7-day events, processing failures, recent jobs, support requests and unexpected workspace membership changes.
2. In the Supabase SQL Editor, check the installed cron job: SELECT jobname,schedule,active FROM cron.job WHERE jobname='bankverto-security-events-retention'; inspect cron.job_run_details for errors, check available database storage and examine aggregate event counts.
3. Inspect Vercel web/processing function logs and deploy errors, Supabase Auth/database logs, and Cloudflare request/AI usage. Export relevant incident evidence using approved, encrypted, appropriately located storage; do not assume provider dashboards retain logs for 180 days.
4. Check login/recovery settings, GitHub branch protections, secrets, support/grievance inbox and Razorpay event history once payments are enabled.
5. Ensure a real operator contact and incident chronology exists for security, privacy, consumer and (where applicable) CERT-In notifications. Keep timestamps and decisions. Never paste credentials or original statements into a ticket.

## Incident playbook
**Detect and triage:** unauthorized access, cross-tenant reads, credential leakage, suspicious billing, data exposure, failed processing or repeated 5xx. Record detection time and affected systems.
**Contain:** revoke exposed credentials/sessions, disable affected endpoints or pause uploads if needed; preserve records and checkpoints.
**Investigate:** read-only verification of actor, workspace and job UUIDs against audit trails and source-provider logs; restrict evidence access.
**Recover:** rotate secrets, fix bugs/RLS, deploy verified builds, retest processing and exports, document root cause and resolution.
**Notify:** evaluate the applicable CERT-In reporting deadline (including potentially six hours for reportable incidents), relevant data-protection requirements, customer notifications and provider escalations without delay. Designate the actual responsible point of contact where required.
**Review:** post-incident evidence, remediation verification, restore operations and follow-up.

## GitHub Actions blocker
Both source repositories are private and owned by one GitHub user account. GitHub-hosted Ubuntu jobs abort with zero runner steps and no job logs, including reruns. This suggests a pre-runner account restriction but does not prove its exact cause.

Operator must check GitHub account Settings → Billing and licensing → Usage / Actions, available free minutes, spending caps, failed-payment banners, and repository Settings → Actions → General. Copy the exact failed-run summary banner. GitHub documentation notes private-repository hosted minutes are metered and a missing payment method can stop jobs after included free minutes are used. Do not raise a paid cap without explicit approval. If minutes remain and no settings explain failure, raise GitHub Support with run IDs and banner. Meanwhile, the Vercel production build tests are an independent *post-merge* gate, not a replacement for pre-merge GitHub CI.

## Open verification
Independent authenticated second-user RLS/exports/deletions, phone/tablet UX, Qwen processing on difficult financial statements, full ICT-system log collection and India residency, and GitHub-runner allocation must still be verified. Personal Plus paid-account activation/cancellation and isolated test capture/refund are verified in razorpay-provider-acceptance.md; remaining CA/PAYG, provider refund/settlement and scheduled-export acceptance are separate.

## Provider retention inspection — 12 October 2026

- The Vercel account returned **zero configured Log Drains** for the team. Vercel's public plan table states Hobby runtime logs are available for **one hour**, not 180 days; the subsequent 19 October signed-in inspection confirmed the team is Hobby. See https://vercel.com/docs/logs/runtime .
- Cloudflare Workers Logs on Free retain logs for **three days**; the paid tier provides seven days, not 180 days. See https://developers.cloudflare.com/workers/observability/logs/workers-logs/ . Direct Workers AI inference is distinct from optional AI Gateway logs, whose defaults can include sensitive prompts and responses: never enable raw-prompt logging just to lengthen retention. See https://developers.cloudflare.com/ai-gateway/observability/logging/ .
- Supabase infrastructure and Auth log retention depends on plan/ingest/query status; Supabase Free has short log limits, and provider infrastructure/audit logs are not covered by the metadata-only database table. See https://supabase.com/docs/guides/platform/manage-your-usage/logs-query and https://supabase.com/docs/guides/security/platform-audit-logs .
- The India-region application event table is limited to selected security metadata and its 190-day daily deletion job was tested. It is **not** an export of full infrastructure logs and does not retrospectively restore expired records. Neither 180-day comprehensive ICT log coverage nor Indian localization of every cloud provider log is certified on the present no-paid-services configuration.

## GitHub Actions failure analysis — October 2026

- Both source repositories are private under the same personal owner. The Web repo has over 1,600 historical workflow executions, and Processing has over 500; hundreds occurred this month. The last successful web runs were on 11 October, followed by many before-runner failures. Processing showed similar transition. Jobs report zero steps, and the GitHub job-log endpoint returns missing log blobs.
- The usual source is **exhausted included private-repository Actions minutes or an account-level spending/billing restriction**. It remains unconfirmed because the installed GitHub connection does not grant access to account billing/usage or account Actions policy APIs. GitHub Free includes 2,000 standard hosted minutes monthly across private repositories; over-quota usage without a payment method is blocked. See https://docs.github.com/en/billing/concepts/product-billing/github-actions .
- Owner action is limited to inspecting GitHub account **Settings → Billing and licensing → Usage**, Actions budgets, payment/warning banner and the failing run summary. Existing workflows already have main-only push, PR testing, least-privilege contents:read and cancellation of superseded runs. A code or YAML-only change cannot unblock exhausted quota. Do not change the repository visibility, payment method or budget without explicit owner approval. Vercel build-time test suites remain the no-cost fallback.

## Owner decisions and monitoring correction — 20 October 2026

The owner supplied Formaexlabs as the operator name; this is configured as the public supplier name. Registration, address, grievance officer/contact and tax status are not inferred. Backups were explicitly excluded from this task by the owner; no backup or restore protection is claimed.

The existing owner-only security-summary RPC now verifies the cleanup job exists, is enabled, retains its expected daily schedule, has succeeded within 26 hours and has no later failed run. Admin warns on missing, disabled, overdue, unexpected-frequency or failed jobs. This is database-retention health monitoring, not an infrastructure log drain or an external alert service. No new raw request/financial/prompt logging is enabled. The actual production cleanup succeeded at 03:17 UTC on 20 October.

Provider inventory: Vercel web and processing runtime logs (Hobby: one hour; no drain), Supabase API/database logs (Free: one day), Supabase external Auth logs (Free: one hour), direct Cloudflare Workers AI operational metadata (provider-determined; no general India-only/180-day assertion), application security events (India database, 190-day purge). Production auth.audit_log_entries currently has zero rows; no historical database-auth audit coverage is claimed. Supabase optional database audit logging is a separate configuration decision because it can store sensitive event metadata.

Complete ICT-log collection/location/retention remains open. The free Vercel plan cannot provide the required drain configuration; adding an application health badge does not close that gap. Retained successful-source originals and raw AI content must not be introduced to fill it. Provider policy/processing boundaries remain as reviewed in provider-operations-verification-2026-10-19.md.

Release verification: PR 137 / production dpl_8pU2qB1Nq8et41KyhartfkdB9TLA READY. Owner Admin displays healthy retention and 20 October 08:47 IST successful cleanup. The public Contact page displays the owner-supplied Formaexlabs supplier name. Tests cover fresh, stale, failed, disabled, missing and incorrectly scheduled job states, owner denial and anonymous execution denial. Test-project positive owner RPC execution was not possible because that isolated project has no designated platform owner; denial there was expected. Actual production owner execution succeeded.
