# Bankverto legal and operational audit — 10 October 2026

**Outcome: technical safeguards improved; production financial-data processing and paid launch are not cleared.** This is an evidence-based product audit, not a legal opinion or certification. It does not verify facts the operator has not supplied, bind providers, establish a legal entity, register tax accounts or conduct a regulator-approved security audit. No paid service, provider upgrade or live financial-data AI test was purchased or performed.

## Scope and known facts

Reviewed public terms, privacy, cookies, refunds, signup, personal/CA uploads, Money Assistant, billing activation/cancellation, support receipts, database grants/RLS and permission boundaries. Public operator/trading name is **Formaexlabs**, product **Bankverto**. Business email is **business.formaexlabs@gmail.com**; support/privacy email is **support.bankverto@gmail.com**. The operator says the business is not government registered and refuses publication of an address or phone. No private details were inferred or published. Corporate form, legal contracting identity, state, turnover, GST registration and account-specific provider agreements remain unverified.

Bankverto delivers software as a service. This does not exclude online services from consumer e-commerce rules. Paid personal-finance purchases must be assessed as consumer services; genuinely commercial purchases may fall outside the statutory consumer definition, depending on their facts. The presence of a CA workspace does not establish a blanket B2B exemption for the whole platform. Free access does not remove privacy, security or provider-contract restrictions.

The 2021 amendment replaces rule 4(1) of the original e-commerce rules: do not read the old incorporation wording as a current universal requirement to form a company. Razorpay expressly offers an unregistered individual onboarding route, subject to its actual KYC and approval. Business incorporation, GST registration, public disclosures and payment-provider approval are separate matters. Existing checkout restrictions are a product launch safeguard, not a claim that the law mandates shutting down every SaaS website.

## Findings and actions

| Finding | Assessment and result |
| --- | --- |
| Hosted AI trial terms and actual financial information | Critical unresolved permission. NVIDIA's published trial contract limits production use and restricts personal/confidential/financial information unless permitted. A model licence, a valid API key, free credits, reference redaction or customer consent cannot override that contract. New uploads and retries now fail closed at database boundaries until documented permission is confirmed. Previously issued dispatch tokens become invalid when permission is revoked. No active jobs existed at the pre-change check. |
| Specific upload acknowledgement could be bypassed | Fixed. Authenticated clients could call the old preparation RPC. That grant is revoked; the owner-executed atomic consent wrapper retains workspace/client/quota validation. Direct document and job inserts already remain unavailable to clients. The permission hold occurs before document/job creation, file transfer or quota use. |
| Money Assistant disclosure and choice | Fixed. Calculated summaries are the default. An AI request needs an explicit choice and the current specific notice, as well as confirmed provider permission. A working processing secret alone does not enable AI. Provider failure preserves a calculated summary. No question or financial summary is sent to NVIDIA on the default or permission-pending path. |
| Complaint receipt and deadline integrity | Fixed. Ordinary accounts could supply receipt timestamps on inserts. They can now insert only their own request type/message/actor. Database defaults create the receipt, and an update trigger supplies the response-update time. Users cannot resolve their own requests. Downloadable recorded copies and support deadlines remain available. |
| Public availability claims | Improved. Home, pricing and upload screens disclose the processing hold before a user attempts a transfer; the main signup CTA no longer promises an immediate upload. Free limits are described as allowances subject to availability. Paid checkout remains pending. |
| Supplier and grievance identity/address/contact | High, unresolved. The verified trading name and emails are published; no legal identity, address, phone, named grievance officer, GST status or GSTIN is invented. Applicable supplier and SPDI collection/grievance requirements can still need identity/address/officer details. Refusal to publish information is respected but cannot itself create a legal exemption. An email-only footer is not certified as sufficient. |
| Hosting terms and provider secondary uses | High, unresolved. Published Vercel Hobby terms restrict commercial use and allow certain model-training uses unless opted out. Actual plan/permission and the account's model-training opt-out were not verified. No upgrade was made. Mumbai functions/database do not establish India-only processing or complete transfer safeguards. |
| Security operations and retention | High, unresolved. CERT-In specifies incident reporting, a point of contact and required ICT logs. Application audit records do not establish coverage of all infrastructure logs or 180-day retention within India. No point of contact, reported incident, full log archive or security certification is fabricated. |
| GST, receipts and recurring payments | Unverified business facts. Existing INR prices disclose total charging, renewals, limits and cancellation; mandatory remedies survive the voluntary refund policy. GST status is not inferred from being unregistered as a company. Determine state, aggregate turnover, supply classification and applicable notifications before invoicing. No GST tax invoice or live recurring mandate was fabricated or tested. |
| Privacy requests and deletion | Existing working controls retained: account-scoped support, public email access without login, source/row/export deletion, download expiry and durable quota counters. Account-wide deletion and legally retained records still need a verified request and an actual operational response. No promise to erase every provider backup or security/payment record immediately. |

## Applicable law and timing

Current sensitive financial-information handling must be assessed under the IT Act/SPDI rules while the relevant DPDP transition provisions are pending. SPDI rules cover purpose-specific collection, refusal/withdrawal, review/correction, reasonable security, grievance handling and transfer protection. Their definition of body corporate is not limited to incorporated companies. A consent checkbox alone is insufficient to prove equal protection by a recipient.

The November 2025 DPDP commencement notification phases substantive provisions and the section 44(2) omission of IT Act provisions over eighteen months. This audit does not treat the full future framework as already enforceable in October 2026. Existing rights and safeguards still matter.

The official September 2026 government announcement says the new e-commerce amendments take effect on **1 January 2027**, including NCH convergence, complaint copies and annual dark-pattern audit/certificate requirements. The announcement was verified; a Gazette-level implementation review remains due before applying the new requirements. No future compliance certificate or NCH membership is claimed.

## Dark-pattern review

Code review found no introduced countdown/false scarcity, unrelated preselected purchase, automatic consent, cancellation fee, guilt-based rejection, advertising cookie activation or hidden service charge. Refund and statutory-remedy links remain public. Annual prices are described as annual charges, not monthly debits. Paid capabilities and workspace-specific allowances remain separated. This review does not certify an unexecuted live payment flow: Razorpay activation, mandate/cancellation behaviour, accepted refund execution and emailed complaints still require operational evidence. The cookie prompt currently has two choices with the same necessary-only storage; it does not authorise financial AI processing or future tracking.

## Free operational work still needed

1. Confirm the actual legal supplier identity, applicable disclosure duties and GST facts. Do not publish a residential address automatically or substitute a false business address.
2. Obtain/read account-specific provider permission for production financial information and transfer/retention/use terms. Check Vercel plan permission and the no-cost model-training opt-out setting. Keep evidence private; do not enter API keys, PAN, Aadhaar, private contracts or customer statements into this repository or support messages.
3. Establish an incident contact, security-log inventory/retention and a response procedure. For a covered known incident, the CERT-In reporting clock is not postponed while a complete forensic investigation is assembled.
4. Read support requests and email, verify requesters, preserve the recorded complaint, act on withdrawal/correction/deletion and document any specific retention exception. Product deadlines require a real person to respond.
5. Confirm refund/cancellation and invoicing operations before activation. Use the provider's approved unregistered-business path if appropriate; do not misrepresent registration.

`financial_processing_permissions` is a service/admin-only evidence record, initially unapproved. Only a documented permission review justifies approval. Its public readiness function returns a boolean; private evidence is never exposed. Approval of this record does not clear the separate supplier, hosting, security and billing launch checks or certify legal compliance. Internal synthetic/offline tests do not require customer bank data and remain available.

## Verification

355 database checks pass, including permission holds, zero quota/document creation, consent wrapper continuity, ordinary-user denial, dispatch and token revocation, isolated receipts and server clocks. Actual HTTP route tests cover calculated summaries, stale/missing AI choice, permission denial, authenticated access and provider-error recovery without real external calls. Standard India, billing, deletion, lint/type/build checks are run before publication; hosted CI runs the remaining application regressions. Live pages and production database grants/readiness are checked after deployment. This does not constitute real-money Razorpay or independent real-statement accuracy testing.

## Primary material

- [Consumer Protection Act, 2019](https://consumeraffairs.gov.in/public/upload/files/CP%20Act%202019_1732700731.pdf), definitions 2(7), 2(16).
- [Consumer Protection (E-Commerce) Rules, 2020](https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf), rules 2, 4, 7; read with the amendment below.
- [2021 amendment, official Gazette](https://egazette.gov.in/WriteReadData/2021/227003.pdf) and [WIPO's government-text record](https://www.wipo.int/wipolex/en/legislation/details/23222). Official direct PDF was intermittently unavailable during follow-up verification; the earlier retrieved amendment and official index confirm the replacement of rule 4(1).
- [SPDI Rules, 2011, government text reproduced by WIPO](https://www.wipo.int/wipolex/en/legislation/details/15063), rules 3–8.
- [MeitY DPDP commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf).
- [Dark Patterns Guidelines, 2023, government Gazette copy](https://consumeraffairs.gov.in/public/upload/admin/cmsfiles/whatsnews/%E0%A4%A1%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%95_%E0%A4%AA%E0%A5%88%E0%A4%9F%E0%A4%B0%E0%A5%8D%E0%A4%A8_%E0%A4%95%E0%A5%87_%E0%A4%A8%E0%A4%BF%E0%A4%B5%E0%A4%BE%E0%A4%B0%E0%A4%A3_%E0%A4%94%E0%A4%B0_%E0%A4%B5%E0%A4%BF%E0%A4%A8%E0%A4%BF%E0%A4%AF%E0%A4%AE%E0%A4%A8_%E0%A4%95%E0%A5%87_%E0%A4%B2%E0%A4%BF%E0%A4%8F_%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%95_%E0%A4%B8%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%A7%E0%A4%BE%E0%A4%82%E0%A4%A4_2023_whatsnews.pdf).
- [PIB announcement of 2026 amendments](https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=294532).
- [CERT-In directions, 28 April 2022](https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf), clauses ii–iv.
- [CBIC CGST registration provision](https://taxinformation.cbic.gov.in/content-page/explore-act/1000291/1000001) and [interstate service registration notification](https://cbic-gst.gov.in/hindi/pdf/integrated-tax/10_2017_IT.pdf); actual applicability and subsequent changes need business facts.
- [Razorpay account setup and unregistered individual KYC](https://razorpay.com/docs/payments/set-up).
- [NVIDIA API Trial Terms](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf), sections 1.2, 1.4, 2.6, 3.3, 4.3.
- [Vercel terms](https://vercel.com/legal/terms), sections 3–4.
