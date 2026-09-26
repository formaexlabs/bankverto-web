import Link from "next/link";
import Brand from "../components/Brand";

export default function PrivacyPage(){return <main className="shell legal-page"><nav className="nav"><Brand/><Link href="/pricing">Pricing</Link></nav><article className="card" style={{maxWidth:900,margin:"50px auto",lineHeight:1.7}}><div className="eyebrow">Legal</div><h1>Privacy Policy</h1><p className="muted">Last updated: September 24, 2026</p>
<h2>1. Scope</h2><p>This policy describes how Formaexlabs, operating Bankverto, handles account information, uploaded bank statements, extracted transactions and service telemetry.</p>
<h2>2. Information processed</h2><p>We may process your email address, authentication data, uploaded documents, document metadata, extracted transaction records, corrections, merchant memory, usage/quota information, billing records and security/audit events needed to operate the service.</p>
<h2>3. Financial documents</h2><p>Bank statements can contain highly sensitive financial information. Documents are intended to be stored in private application storage and processed only for the requested workflow and associated account/workspace.</p>
<h2>4. AI processing</h2><p>AI may be used for enrichment such as merchant normalization, categorization and the Money Assistant. The application is designed to send only the context needed for the relevant operation; outputs can be uncertain and should be reviewed.</p>
<h2>5. Payments</h2><p>Payments and recurring billing may be handled through Razorpay. Bankverto does not require you to provide payment-card credentials directly to the application where the payment provider handles them.</p>
<h2>6. Security</h2><p>We use measures such as authenticated access controls, private storage, database authorization policies, scoped workspaces, secure server-side secrets and audit logging. No system is completely secure.</p>
<h2>7. Retention and deletion</h2><p>We retain information for as long as necessary to provide the service, maintain security, satisfy legal obligations and resolve disputes. Product deletion controls may remove associated documents and records where supported.</p>
<h2>8. Your rights</h2><p>Depending on your jurisdiction, you may have rights concerning access, correction, deletion, restriction or objection. Indian users may have rights available under applicable data-protection law, including the Digital Personal Data Protection Act, 2023 and rules as applicable. Contact the service operator through the support channel available in Bankverto to exercise applicable rights.</p>
<h2>9. International users</h2><p>Depending on infrastructure and service providers, information may be processed in jurisdictions outside your country, subject to applicable law and contractual safeguards.</p>
<h2>10. Changes</h2><p>We may update this policy as the service evolves. The date above indicates the latest revision.</p>
<h2>11. Contact</h2><p>For privacy requests, use the support/contact channel provided in Bankverto and include enough information to identify the relevant account without sending passwords or payment credentials.</p>
</article></main>}
