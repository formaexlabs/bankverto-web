import Link from "next/link";
import Brand from "../components/Brand";

export default function TermsPage(){return <main className="shell legal-page"><nav className="nav"><Brand/><Link href="/pricing">Pricing</Link></nav><article className="card" style={{maxWidth:900,margin:"50px auto",lineHeight:1.7}}><div className="eyebrow">Legal</div><h1>Terms of Service</h1><p className="muted">Last updated: September 24, 2026</p>
<h2>1. Service</h2><p>Bankverto, operated by Formaexlabs, provides software for converting bank statements into structured financial data, reviewing transactions, analytics and related workflows. Features and limits depend on the selected product plan.</p>
<h2>2. Account</h2><p>You are responsible for maintaining the confidentiality of your account credentials and for activity performed through your account. Keep recovery email access current.</p>
<h2>3. Financial documents</h2><p>You retain responsibility for the documents and financial information you upload. You authorize Bankverto to process uploaded content to provide the service. Do not upload information you are not authorized to process.</p>
<h2>4. Accuracy and financial decisions</h2><p>Extraction, OCR and AI enrichment can contain errors. Bankverto is a data-processing and productivity service, not a bank, auditor, tax adviser, investment adviser or legal adviser. Review outputs before relying on them for accounting, tax or other consequential purposes.</p>
<h2>5. Plans, payments and limits</h2><p>Personal Finance and CA Workspace are separate products. Recurring quotas, page limits, upload limits, seats, clients and PAYG credits are governed by the plan displayed at purchase. Taxes, payment-provider terms and applicable refund rules may apply.</p>
<h2>6. Acceptable use</h2><p>You must not misuse the service, attempt unauthorized access, upload malicious content, circumvent quotas, or interfere with service availability or security.</p>
<h2>7. Availability and changes</h2><p>We may maintain, update or discontinue features. We will use reasonable efforts to keep the service available but do not guarantee uninterrupted operation.</p>
<h2>8. Privacy</h2><p>Our <Link href="/privacy">Privacy Policy</Link> explains data handling. Security controls are designed to reduce risk, but no internet service can guarantee absolute security.</p>
<h2>9. Contact</h2><p>For service or legal questions, use the support/contact channel provided in the Bankverto product or the account owner’s support instructions.</p>
<h2>10. Governing law</h2><p>These terms are intended to operate subject to applicable law. For users in India, mandatory consumer, data-protection and other statutory rights are not excluded by these terms.</p>
</article></main>}
