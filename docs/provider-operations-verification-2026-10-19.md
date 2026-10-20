# Provider and operator verification, 19 October 2026

## Verified account/configuration facts

| Record | Evidence | Result |
| --- | --- | --- |
| Production Supabase | Project API: `efauuvcfhevoqwzuwhvo`, `ACTIVE_HEALTHY`, `ap-south-1`; organization API: `plan=free`, `tier_free` | Database region and Free plan confirmed. This does not establish India-only processing by every provider. |
| Application security events | Production SQL: 31 events; earliest 13 October; private table records selected predefined event kinds and internal references | Selected application events only; no claim of comprehensive infrastructure logs. |
| Retention cleanup | `bankverto-security-events-retention`, active, `17 3 * * *`; last three runs on 17, 18 and 19 October succeeded | Installed 190-day purge policy and actual daily execution verified. The young dataset cannot prove 190 days of historical coverage. |
| Vercel | Signed-in project UI identifies Hobby; team API identifies the expected project owner; team-wide drain API returned an empty list | No configured Vercel log drain. No commercial-use exception or paid plan was evidenced. |
| Operator records | Sole-owner Admin panel lists missing supplier name/address, named grievance officer/email/phone, confirmed tax status and operating confirmations | Absence is verified. No personal information, KYC identity or contractual acceptance was inferred or filled in. |
| Published contacts | Source contact/policy pages publish the supplied trading/product names and support/business email links | Publication is verified; an email link does not prove a staffed grievance process or delivered mailbox test. |

## Current provider terms and retention

Supabase's DPA states that it forms part of the customer agreement and is effective with it. It describes processor/subprocessor roles, safeguards and conditional transfer clauses. Its published existence is evidence of available standard terms, not proof of the operator's contracting identity, authority, account acceptance record or every processing instruction. A bespoke separately signed DPA must not be invented as a universal requirement.

Supabase's current Free plan lists one day for API/database logs, one hour for Auth audit logs, no included log drain and no included automatic backups/PITR. The production account is confirmed Free. Application security events and their purge job do not extend provider log retention or create a backup/restore arrangement.

Vercel's current Hobby documentation restricts it to personal, non-commercial use and lists one hour of runtime logs. This is a concrete commercial-hosting mismatch for a monetized Bankverto launch unless the operator obtains applicable permission or changes hosting/plan. Changing the product domain does not change these terms. No paid service, billing change or contract acceptance was initiated during this review.

Cloudflare's Workers AI commitment states that customer content is not used to train AI models. Standard inference has a content-retention commitment subject to stateful features, logging/caching and legal/security exceptions; operational metadata is separate. Bankverto's configured code uses the direct Workers AI endpoint, not a separate AI Gateway. This does not certify Cloudflare's internal log geography or duration. Workers Logs Free retention is three days, but that Worker logging product must not be presented as evidence of direct Workers AI account retention.

Cloudflare's Self-Serve Agreement incorporates its DPA in the circumstances in section 6.1. Section 2.2.1(h) separately restricts processing/collecting personal or business credit-card information on a web property receiving Free Services. The review did not establish a blanket prohibition on all bank-transaction narration, or a universal requirement for separate written permission for any financial data. The actual account agreement, credit-card restriction and processing scope still need an operator decision; no confirmation flag was set from the no-training statement alone.

## Applicable operating requirements

The CERT-In directions contain 180-day secure ICT log retention within India, a designated point of contact and incident reporting duties for the stated categories of organizations. The present evidence does not demonstrate comprehensive coverage, Indian location of all provider logs or an exercised incident response process. A 190-day application table cannot certify those wider arrangements. Collecting raw statements, prompts, credentials or full payment information in logs would not repair the coverage gap.

The DPDP Rules Gazette gives phased commencement: specified institutional rules took effect on publication; Rule 4 after one year; Rules 3, 5–16, 22 and 23 after eighteen months. The full future regime must not be labelled already operative on 19 October 2026. Published notices, upload acknowledgements, access/deletion controls and request intake are implemented controls, not a declaration of complete DPDP compliance.

Supplier identity, applicable public contact/address disclosures, tax treatment, incident ownership, provider-contract acceptance evidence, backup/restore and support/refund operations remain factual operating inputs. Neither source code nor choosing to leave a field blank verifies them. Razorpay KYC/settlement details are not automatically the website's legal supplier record.

## Primary sources checked

- Supabase DPA: https://supabase.com/legal/customer-resources/data-processing-addendum
- Supabase current plan table: https://supabase.com/pricing
- Supabase log sources/export: https://supabase.com/docs/guides/observability/logs
- Vercel Hobby terms/capacity: https://vercel.com/docs/plans/hobby
- Vercel runtime retention: https://vercel.com/docs/logs/runtime
- Cloudflare Workers AI content use: https://developers.cloudflare.com/workers-ai/platform/data-usage/
- Cloudflare Self-Serve Agreement: https://www.cloudflare.com/terms/
- Cloudflare DPA: https://www.cloudflare.com/cloudflare-customer-dpa/
- Cloudflare Worker log retention: https://developers.cloudflare.com/workers/observability/logs/workers-logs/
- CERT-In directions: https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf
- DPDP Rules Gazette: https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf

## Domain migration boundary

Resend domain verification, sending credentials, live Bankverto templates, Confirm Email, controlled verification/recovery delivery and Razorpay domain/redirect/webhook checks are intentionally deferred to the owned `.com` migration. Existing `vercel.app` payment and entitlement evidence remains valid; a DNS switch does not complete the operating arrangements above.
