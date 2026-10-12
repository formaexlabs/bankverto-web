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
Independent authenticated second-user RLS/exports/deletions, phone/tablet UX, Qwen processing on difficult financial statements, full ICT-system log collection and India residency, and GitHub-runner allocation must still be verified. Paid checkout stays deferred.
