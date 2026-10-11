# Bankverto India launch: individual supplier, consumer compliance and AI privacy — 11 October 2026

This is an evidence and operations checklist, not legal clearance, a tax filing, proof of a registered business, or a warranty against litigation. No personal address, identity number, age, GSTIN or payment credentials are to be committed here.

## 1. Business structure decision

India's Startup India guidance says sole proprietorship is not created by a company-incorporation procedure. A legally competent person can potentially supply SaaS under a trading name without incorporating a company, **subject to** tax, payment-provider KYC, state/local establishment rules, any necessary trade/professional permits, and consumer and privacy responsibilities. A proprietorship is not a separate legal person: the owner has unlimited personal liability. Private Limited, LLP or OPC incorporation is not automatically obligatory solely because the product is subscription software.

Before collecting money, establish and privately document the **actual legal supplier** (verified human name or registered entity), whether the trade name is Formaexlabs, contact and service address, state/UT of operation, age/legal capacity to contract, banking/payments KYC and anticipated domestic/international sales. Never label a trading name 'Pvt Ltd', 'registered company', GST-registered or an accredited financial institution unless proven.

Source: https://www.startupindia.gov.in/content/sih/en/international/go-to-market-guide/types-of-businesses.html

## 2. Tax and payments: confirm individual facts

Service-provider GST registration is usually subject to aggregate turnover thresholds, commonly ₹20 lakh (₹10 lakh in specified states), but exemptions, place-of-supply rules, exports and special registration triggers need review for actual transactions. The notification 10/2017-Integrated Tax exempted certain interstate taxable services below the relevant threshold. **Do not simply assume an interstate customer or a SaaS subscription always makes GST registration mandatory or always exempts it.** Income tax and revenue records are a separate obligation regardless of GST registration. Do not issue an invoice with an invented GSTIN or collect GST as a non-registered supplier.

Required decisions: location/state, fiscal-year turnover across the supplier's PAN, service classification and pricing, domestic/foreign customers, international payments and settlement, GST registration obligation, invoice/receipt numbering and legal supplier identity. Verify actual Razorpay individual/unregistered onboarding and current KYC; account activation is not legal clearance.

For the web app: online prices no longer assert that tax is universally included. The buyer must see the final payable amount at checkout; no false countdown or preselected recurring consent; make annual/monthly renewals and refunds transparent.

Sources:
- https://cbic-gst.gov.in/pdf/01062019-GST-An-Update.pdf
- https://cbic-gst.gov.in/hindi/integrated-tax.html
- https://razorpay.com/blog/minimum-documents-payment-gateway-onboarding-india/

## 3. Indian consumer-facing SaaS duties

SaaS is a service; an absence of shipped goods alone does not exclude consumer or e-commerce obligations. The 2020 e-commerce rules require appropriately scoped operator/grievance details, a mechanism for complaints and timelines of acknowledgement within 48 hours and redress within one month. Bankverto already offers public email and signed-in request receipts, and mentions the National Consumer Helpline. **These deadlines require a real operator to act**; an auto-generated ticket is not a complete resolution.

Checklist before paid launch:
- Disclose the real legal supplier, contact/grievance officer, address and business registration/GST details when applicable. Set existing BANKVERTO_LEGAL_* env values only after verifying private facts.
- Review the refund policy, cancellation without hidden obstacles, renewal authorization, scheduled charges, fair pricing and receipts.
- Keep a private complaint register with request ID, receipt timestamp, contact reply, complaint category, action/outcome and relevant evidence.
- Respect withdrawal of consent and data access/deletion requests, preserve evidence securely; records retained for disputes, law or backups need justified schedules.
- Review 2026 E-Commerce Amendment Rules and commencement before January 2027; establish any additional mandated grievance/NCH/dark-pattern processes.
- Avoid promises such as 'all bank statements supported', '100% accurate', 'legally compliant', 'tax approved', 'bank certified' or 'guaranteed private'.

Sources:
- https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf
- https://consumeraffairs.gov.in/pages/latest-news
- https://consumeraffairs.gov.in/pages/consumer-protection-acts

## 4. Sensitive financial data and AI provider transfer

Current statement extraction happens in the Bankverto processing backend; **the LLM enrichment request sends transaction-level context to Cloudflare Workers AI**. Long references are redacted in code, but names, amounts, dates and contextual narrations may remain identifying. Cloudflare's Workers AI data usage policy says no model training or service improvement using customer content without explicit consent. This does **not** mean there is zero external processor or that provider security logs/metadata cannot be retained; storage services and AI Gateway logging must be configured separately. Bankverto currently connects directly to the Workers AI endpoint, not AI Gateway.

Do not switch model based on no-training language. Actual lower-usage model substitution needs transaction accuracy, evidence, full payload, retries and reasoning token measures. The processing backend pins GPT-OSS-20B and the production database checks that provenance; a one-line model change will fail.

Required operations:
- Collect affirmative authority for uploading third-party/client financial statements.
- Minimise provider payloads and reject unnecessary identifiable reference strings. Model outputs must not modify authoritative dates/amounts/balances.
- Never log raw requests/responses; verify instrumentation, gateway logs, errors and exports rather than relying only on application logs.
- Document vendor DPA, geographical processing and subprocessor policies, lawfully handling cross-border financial information.
- Create an incident point of contact, reporting playbook and log-retention inventory under applicable CERT-In directions; do not claim completed logs without evidence.
- Do not enable payments or claim complete compliance just because cloud configuration, API keys or the AI model works.

Sources:
- https://developers.cloudflare.com/workers-ai/platform/data-usage/
- https://developers.cloudflare.com/ai-gateway/observability/logging/
- https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf

## 5. What has changed in code

- Current public Terms/Refunds no longer claim that all tax is included regardless of supplier status.
- Terms and privacy version 2026-10-11 are published; an updated policy acceptance is offered from account Settings for users who do not yet have the new versions.
- Supabase policies/triggers accept the current versions. Previous versions are accepted only within the one-day overlap ending 2026-10-12T00:00:00Z to prevent breaking the currently live signup during deployment. Missing adult confirmation is always rejected.
- Privacy explicitly identifies Cloudflare as an external AI processor and does not claim on-device-only execution.
- Public disclosure distinguishes Formaexlabs the trading name from a verified legally responsible supplier.
- Checkout remains behind the existing business and security readiness gates; **no supplier credentials have been invented or unverified paid access enabled**.

## 6. Operator details needed before final commercial clearance

The user must privately confirm their Indian state/UT, legal capacity/age (if under 18, a competent adult/business structure is required for provider contracts), intended invoice legal name, real support/grievance details and address suitable for publication, whether GST-registered, projected annual turnover, whether sales will be India-only or international, and whether a suitable individual/unregistered payment account has been approved. Seek authoritative written advice if those facts trigger uncertainty; a model cannot guarantee no legal exposure.
