> Historical audit snapshot: the later Cloudflare cutover supersedes the NVIDIA-specific provider choice and precautionary upload/retry hold described below. See [current setup and behavior](../../operations/cloudflare-setup.md). Other legal findings remain unresolved unless independently verified.

# India readiness — 10 October 2026

This release improves product behaviour and legal disclosures. It is not a legal opinion, certification or confirmation that commercial launch is permitted.

## Implemented

- `en-IN` presentation, Indian rupee grouping, IST account/event timestamps and April–March financial-year shortcuts. Source statement dates, amounts, foreign currencies and UTC monthly quota accounting are preserved. The monthly UTC reset is displayed as 05:30 IST.
- Web functions use Mumbai (`bom1`); the database is already in Mumbai. This does not establish India-only residency: AI providers, hosting services, support operations, backups and payment providers may involve other countries. The processing deployment is unchanged.
- Current terms/privacy versions and affirmative adult confirmation at signup. Historical agreements remain historical. Existing users can explicitly record current acceptance in Settings.
- An unchecked, specific upload acknowledgement explains authority, required enrichment, providers and personal information. Its version/time/account/document record is inserted atomically with upload preparation. The previous preparation RPC is no longer executable by authenticated or anonymous clients after migration `20261010110013`; the consent wrapper still calls it internally. Direct document/job inserts remain unavailable to clients.
- A public refunds/cancellation policy, total INR prices, renewal frequency, annual charging and one-time pack disclosures. Mandatory consumer remedies remain available. Support provides a downloadable recorded request and shows 48-hour acknowledgement and calendar-month resolution deadlines; these require a staffed support process.
- Configurable public legal supplier/address/grievance/contact/GST disclosures. Missing details are displayed as pending, not invented.
- New purchases, PAYG orders, paid plan changes and provider catalog activation are blocked unless business disclosures and production arrangements are confirmed. Cancellation and reconciliation remain available.

## Facts and arrangements still needed

The operator has supplied Formaexlabs as the unregistered business/trading name, Bankverto as the product name, business.formaexlabs@gmail.com for business enquiries, and support.bankverto@gmail.com for support. These public contacts are published without representing Formaexlabs as an incorporated or government-registered company. The operator has explicitly declined to disclose an address or telephone number; those fields remain empty and unpublished. Do not populate them from inferred personal information, infer GST status from business registration status, or bypass the paid-launch checks. The actual legal contracting identity and applicable mandatory public disclosures remain unresolved.

1. Actual legal supplier name, principal address, named grievance officer, grievance email, contact telephone and confirmed GST registration status. If registered, publish the actual GSTIN. Confirm GST treatment and issue the applicable lawful invoices/receipts; a payment provider reference is not by itself a GST tax invoice.
2. Hosting terms that permit this commercial product. Vercel's published Hobby terms permit only personal/noncommercial use. The connected team API does not expose billing plan information, so the actual subscription/any separate permission must be checked by the account owner. No upgrade or purchase was made by this release.
3. NVIDIA permission covering production AND the actual personal/confidential financial information sent to its API, plus applicable processing/transfer arrangements. Published API trial terms allow internal evaluation/testing, prohibit production without a separate arrangement and restrict personal/confidential/financial information unless expressly permitted. They also permit content use for model/service improvement. Redacting long references does not necessarily remove personal information from names/descriptions. A model's open-source license does not override the hosted API contract. The follow-up legal audit pauses new financial-data uploads and retries at the database and API boundaries until documented permission is confirmed. Optional Money Assistant AI uses the same permission record plus a specific request choice; calculated summaries remain available. This release neither switches providers nor treats real-bank-data trial processing as approved.
4. Applicable CERT-In security operations: a designated point of contact, a process to report specified incidents within six hours of noticing them/being notified, and required ICT logs retained securely for 180 days within India. Existing app audit records are not proof that all required ICT logs are retained. Avoid raw statements, names, authentication secrets or payment credentials in security logs. Verify coverage, access controls and incident drills before confirming readiness.
5. A real support/refund operation and provider contracts. Confirm scope and applicability with qualified Indian counsel and a tax professional using the actual entity and customer model.

The three server-only `BANKVERTO_*_CONFIRMED` production flags are operator confirmations of documented arrangements, not automatic legal compliance. Do not set them to bypass missing permissions. Keep the supporting records outside source control; never commit private contracts or identity documents. Configure accurate public disclosure fields separately.

## Timing

The DPDP framework has phased commencement. This release does not claim all substantive DPDP provisions are already in force on this date. Current applicable law remains relevant. The notified 2026 consumer e-commerce amendments take effect on 1 January 2027; review the NCH convergence and annual dark-pattern audit/certificate requirements before that date. No audit certificate, NCH membership or statutory registration has been fabricated.

## Primary sources reviewed

- [MeitY: DPDP commencement notification, November 2025](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf)
- [Consumer Protection (E-Commerce) Rules, 2020](https://thc.nic.in/Central%20Governmental%20Rules/Consumer%20Protection%20(E-Commerce)%20Rules,%202020.pdf)
- [PIB: 2026 e-commerce amendments](https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=294532)
- [CERT-In directions, 28 April 2022](https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf)
- [Vercel terms, section 4](https://vercel.com/legal/terms)
- [NVIDIA API Trial Terms, sections 1, 2.6, 3.3 and 4.3](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf)
- [Vercel function regions](https://vercel.com/docs/functions/configuring-functions/region)
- [Vercel Queues concepts](https://vercel.com/docs/queues/concepts)

## Validation

India calendar/policy/readiness/deadline assertions; HTTP route rejection and side-effect checks; full database security suite including 20 new consent/age/isolation/idempotency/deletion checks; standard application regressions, lint, type checking and production build. Live provider payments and real-statement NVIDIA calls are intentionally outside this legal-readiness release.
