# Bankverto: privacy and security operations (11 October 2026)

## Scope and current evidence
This is an operator runbook, not proof of compliance or a legal opinion. Sole operator: the person running Formaexlabs. Do not publish personal identification documents, API secrets, or customer financial statements in this repository.

Live Supabase audit on 11 October 2026:
- Bank statements and export storage buckets are private (public=false), with explicit MIME and size limits.
- All 57 authenticated-accessible SECURITY DEFINER functions inspected have no anonymous EXECUTE grant; their individual ownership/authorization checks are **not all certified**.
- Supabase advisor reports 57 authenticated SECURITY DEFINER warnings, three RLS-without-policy informational entries, and leaked-password protection unavailable/not enabled. The latter would require a paid upgrade, which is out of scope.
- Original source statements are processed through Bankverto's normal processing backend. Select transaction details are sent to Cloudflare Workers AI, an external processor. Cloudflare's no-training statement is not a promise that data never leaves Bankverto.
- AI source code logs aggregate request/token counts without intentionally logging raw prompts or responses. Redaction has been extended for conventional email addresses, Indian PAN, grouped Aadhaar-format numbers, and Indian mobile numbers. This is minimization, not guaranteed de-identification.

## Daily operational checklist for the operator
1. Review Help/privacy emails and support tickets, processing failures, unusual logins, permissions changes and high-volume exports.
2. Respond personally to requests and keep a private ticket register. A generated receipt is not an actual complaint resolution.
3. Review abuse indications, failed deployments, credential incidents and quota exhaustion. Do not copy raw statements or model inputs into issue trackers or diagnostic tools.
4. Check sensitive secrets and production access: only appropriate owners should hold administrator/service keys. Do not expose them through screenshots or logs.

## Incident response
1. Record the first detection time in UTC and local time, incident ID, reporter, affected service and initial evidence securely.
2. Contain compromised credentials/endpoints without erasing forensic evidence; triage suspected exposure of financial records.
3. Assess whether a reportable incident has occurred. CERT-In's April 2022 directions require covered incidents to be reported within six hours, with later supplemental information where necessary. Do not wait for full investigation to report a qualifying incident.
4. Designate an actively monitored point of contact, submit required reports and notify affected users/regulators where applicable. The operator must actually perform these actions.
5. Patch, rotate relevant secrets, verify tenant isolation and restore service only when safe.
6. Record remediation and review the incident.

Official: https://www.cert-in.org.in/Directions70B.jsp

## Logs and retention
The CERT-In directions include a rolling 180-day ICT-system logging requirement with India retention for covered entities. A Supabase audit table by itself does not prove compliance. Create a **private inventory** covering authentication, Vercel frontend and processing, Supabase database/storage, billing/webhooks and Cloudflare. For each, record owner, geographic location, actual retention period, export/restore procedure, access restrictions and privacy-safe content. Existing Vercel/Supabase free-tier log retention and geography have NOT been verified as sufficient. Do not falsely claim 180-day compliance or promise an unconfigured archive.

## Financial-data minimization and AI
- Avoid forwarding bank statements to any third-party benchmark; use synthetic rows only.
- Preserve immutable extracted amounts, balances, dates and source evidence. AI-only category/name suggestions require validation.
- Workers AI is an external recipient of selected transaction-level text and metadata. Cloudflare says it does not train on Workers AI customer content without explicit consent: https://developers.cloudflare.com/workers-ai/platform/data-usage/
- This integration uses the direct account API; adding AI Gateway could introduce default logging of prompt/response data. Disable that logging if a gateway is added: https://developers.cloudflare.com/ai-gateway/observability/logging/
- Verify applicable provider contracts/DPA, subprocessors, transfers and real account settings instead of inferring permission from a valid API key.

## Privacy-request procedures
1. Verify requester's authority for personal or CA data; never reveal client records across workspaces.
2. Record data-access, correction, export, consent withdrawal, objection and deletion requests with receipts, owner, due date and actual outcome.
3. Ensure deletion workflows remove original documents and derived data within permitted scope. Retain only documented legally necessary audit/payment records; verify backup expiry and restores.
4. Keep specific financial-upload consent independent from cookies and general service terms.
5. For qualifying complaints, meet acknowledgement and resolution deadlines through human operational action.

## Still unconfirmed
- Real staffed/monitored security contact, incident response and provider contract acceptance.
- Infrastructure log-retention duration/location and completeness of coverage.
- Individual privileged-RPC correctness beyond grant status and repository tests.
- End-to-end authenticated privacy deletion/export/billing/incident drills.
- Supplier legal identity, contractual capacity, GST facts, operating state and suitable address.

Never label any of these as completed merely because this runbook is present.