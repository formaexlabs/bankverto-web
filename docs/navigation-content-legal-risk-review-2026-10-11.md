# Bankverto navigation, copy and legal risk review — 11 October 2026

## Scope and verification boundaries
- Examined the source for all 51 `app/**/page.tsx` routes on the feature branch, plus the navigation, processing-readiness component, settings, public pricing and billing controls.
- This is a *static content and routing review*, not a claim that all 51 pages have passed logged-in phone/tablet visual QA, end-to-end account tests, accessibility review, or external legal certification. Page content in shared components and live third-party services needs separate runtime checks.
- Earlier UI cleanup and existing privacy, refunds, terms, CA workspaces, exports, account deletion, and admin restrictions remain in place unless expressly changed below.

## UI decisions implemented
1. Personal sidebar uses Overview, Statements, Transactions, Analytics and Accounts as primary destinations. Detailed financial reports remain at `/reports`, are accessible from Analytics (preserving range and currency) and via workspace page search. Entitlement enforcement remains server side.
2. Billing & usage is distinct from operational overview and has not been deleted: subscriptions, limits, payment history and cancellation remain at `/billing` and `/ca/billing`. Those are accessible from account/practice settings and, for Personal, dashboard usage. Page search also preserves access; redundant main sidebar links have been removed.
3. Practice billing settings link is visible only to practice managers, scoped with the exact workspaceId. Admin page is still isolated behind the existing sole-owner checks.
4. The public processing notice is initially hidden. Only a successful health-status response reporting `ready:false` shows a subtle notice. Network errors do not turn a mere pending probe into an alarming banner. **Uploads retain their own fail-closed readiness check** and are disabled unless the service confirms readiness.
5. No operational modules, accounting exports, pricing records, tables, documents, user permissions or billing endpoints were removed.

## Outstanding risk findings (cannot honestly mark compliant)
| Priority | Issue | Required human or operational verification |
| --- | --- | --- |
| Critical before monetisation | **Hosting commercial use rights** | Vercel's published Hobby terms restrict projects to personal/non-commercial use; confirm actual team plan and permission. Commercialising on an unapproved free Hobby plan is not cleared. See https://vercel.com/legal/terms and https://vercel.com/docs/limits/fair-use-guidelines |
| Critical for third-party statements | **Provider handling of identifiable financial data** | Verify Cloudflare Workers AI terms, any provider-side retention/logging, necessary data-processing contracts and cross-border safeguards for actual production configuration; private permissions must be evidenced rather than inferred from a working API key |
| High before paid checkout | **Supplier, grievance and GST/tax facts** | Required legal supplier identity, address, named grievance officer, phone, GST status/registration and invoicing specifics are still not independently verified. Do not invent them or activate checkout on assumed facts. Existing `paidLaunchReadiness` blocks checkout until confirmations |
| High before promising total prices | **Unverified tax-inclusive claims in public Terms and Refunds** | Public Terms and Refunds state listed INR prices include applicable taxes. Tax treatment must be established from supplier facts, not guessed. Terms edit was not published in this change; review these claims together and version/record updated acceptance before commercial launch |
| High for security operations | **Incident response/log retention and legal deadlines** | Confirm responsible incident contact, whether CERT-In rules apply to this operation, relevant logs, 180-day retention in India, notification process and actual response capability. See https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf |
| High for consumer rights | **SaaS may still be an online consumer service** | Do not treat 'no physical goods' as a legal exemption from consumer-protection/e-commerce requirements. See https://consumeraffairs.gov.in/pages/consumer-protection-acts. September 2026 announced amendments have an announced 1 January 2027 effective date; verify final Gazette implementation |
| High for user privacy | **Client authority and rights handling** | Verify actual client authorisations, grievance response workflows, deletion/backups, age gate, DSAR follow-up, storage/provider DPA, and staff access. Cookie consent alone is not financial-data consent |
| Medium | **Visual regression** | Authenticated screenshot walkthrough at 320/768/1024/desktop for Personal and CA; test populated/empty/loading/error states, the renamed navigation, Paywall and financial report routing |
| Medium | **Full CI environment** | GitHub Actions runner had a pre-step failure before tests on previous changes; re-run actual CI and investigate runner/permissions. A Vercel compile alone is not proof that every test passes |

## Product-claims principles
- Never promise 100% accurate extraction, guaranteed legal compliance, audited financial statements, any specific provider's universal format support, bank-level regulation or effortless taxes.
- Explain that report totals are derived from uploaded records and exclude unprocessed/missing transactions; review source documents for tax/accounting decisions.
- Do not advertise paid plans as purchasable until real checkout, the business and provider readiness checks, tax disclosures and statutory refunds/cancellation handling are confirmed.
- Keep refund, grievance, privacy and terms links publicly accessible. Do not hide material limitations merely to make screens look cleaner.

## Acceptance
Current source-level checks can verify navigation labels, continued report/billing access, workspace scoping and absence of the initial false-yellow processing banner. Production compilation, runtime rendering, mobile accessibility, payment operations, actual legal authorisations and data protection remain separately required. **Do not describe this source review as a lawsuit-prevention guarantee or a complete legal audit.**
