import { headers } from "next/headers";
import { breadcrumbSchema, publicPageMetadata, safeJsonLd } from "@/lib/seo";
import LegalDocumentLayout, { type LegalSection } from "@/app/components/caldera/LegalDocumentLayout";

export const metadata = publicPageMetadata({
  path: "/privacy",
  title: "Bankverto | Privacy Policy (DPDP Act 2023)",
  description:
    "How Formaexlabs processes Personal Finance and CA client financial statements under India's Digital Personal Data Protection Act, 2023.",
});

const SECTIONS: LegalSection[] = [
  {
    id: "roles",
    title: "1. Data Fiduciary vs. Data Processor Roles",
    plainEnglish:
      "For Personal Finance accounts, Formaexlabs is the Data Fiduciary. For CA Workspaces, your CA Firm is the Data Fiduciary and Formaexlabs acts strictly as your Data Processor.",
    content: (
      <>
        <p>
          Bankverto is operated by <strong>Formaexlabs</strong> (Mumbai, Maharashtra, India) in compliance with India&apos;s{" "}
          <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>.
        </p>
        <ul>
          <li>
            <strong>Personal Finance Workspace:</strong> When you upload your own bank or credit card statements, Formaexlabs acts as the{" "}
            <strong>Data Fiduciary</strong> determining the purpose and means of processing solely to deliver your requested ledger, analytics, and subscription insights.
          </li>
          <li>
            <strong>CA Workspace:</strong> When a Chartered Accountant, tax practitioner, or firm uploads third-party client statements, the{" "}
            <strong>CA / Firm is the Data Fiduciary</strong> and Formaexlabs acts strictly as a <strong>Data Processor</strong> under the CA Data Processing Addendum (DPA).
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "zero-retention-ai",
    title: "2. Ephemeral Source Files & Zero-Data-Retention AI",
    plainEnglish:
      "Raw PDFs, spreadsheets, and images are deleted automatically right after verified extraction. AI inference runs under Cloudflare Workers AI Zero Data Retention—never training models on your statements.",
    content: (
      <>
        <p>
          Uploaded raw statement files (<code>PDF</code>, <code>CSV</code>, <code>XLSX</code>, <code>OFX</code>, <code>XML</code>, <code>MT940</code>, <code>JPG/PNG</code>) are stored temporarily in encrypted private object storage (AES-256) strictly for extraction.
        </p>
        <ul>
          <li>
            <strong>Immediate Post-Extraction Purge:</strong> Once the final verified page checkpoint is committed to your ledger, the raw source file is purged from storage and <code>source_deleted_at</code> is recorded. Failed or abandoned uploads are swept automatically within 24 hours.
          </li>
          <li>
            <strong>Zero-Data-Retention AI Inference:</strong> Page images and minimized transaction text are processed via Cloudflare Workers AI (<code>@cf/google/gemma-4-26b-a4b-it</code>) with <code>store: false</code> under Zero Data Retention—no prompts, images, or outputs are logged or used for model training.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "subprocessors",
    title: "3. Authorized Sub-Processors",
    plainEnglish:
      "We only share data with six vetted infrastructure providers needed to run authentication, AI extraction, hosting, payments, email, and optional analytics.",
    content: (
      <div style={{ overflowX: "auto" }}>
        <table className="workspace-ledger-table">
          <thead>
            <tr>
              <th>Sub-Processor</th>
              <th>Purpose</th>
              <th>Data Scope</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Supabase (PostgreSQL &amp; Storage)</td>
              <td>Authentication, RLS-isolated ledger storage, temporary encrypted upload staging</td>
              <td>Account profile, extracted ledger rows, ephemeral source file</td>
            </tr>
            <tr>
              <td>Cloudflare Workers AI</td>
              <td>Zero-retention statement extraction &amp; transaction humanization (Gemma 4 26B)</td>
              <td>Transient page images / minimized narrations (<code>store: false</code>)</td>
            </tr>
            <tr>
              <td>Vercel</td>
              <td>Application hosting &amp; serverless queue workers (Mumbai <code>bom1</code> region)</td>
              <td>In-transit encrypted HTTP &amp; queue payloads</td>
            </tr>
            <tr>
              <td>Razorpay</td>
              <td>Subscription &amp; PAYG order billing in INR/USD</td>
              <td>Billing metadata &amp; payment verification</td>
            </tr>
            <tr>
              <td>Resend</td>
              <td>Transactional account &amp; security emails</td>
              <td>Recipient email &amp; notification metadata</td>
            </tr>
            <tr>
              <td>PostHog (Optional)</td>
              <td>Product analytics (when configured)</td>
              <td>Pseudonymous usage events; zero financial amounts or narrations</td>
            </tr>
          </tbody>
        </table>
      </div>
    ),
  },
  {
    id: "grievance",
    title: "4. Your Rights & Mumbai Grievance Officer",
    plainEnglish:
      "You can access, correct, export, or permanently delete your workspace data anytime. Our Mumbai Grievance Officer acknowledges requests within 72 hours and resolves them within 15 days.",
    content: (
      <p>
        Under the DPDP Act 2023, you have the right to access, correction, erasure, and grievance redressal. Deleting a client in the CA Workspace or deleting your account triggers an atomic cascading deletion across all transactions, Tally profiles, invoice matches, and temporary export artifacts.
        <br />
        <br />
        <strong>Grievance Officer:</strong> Formaexlabs, Mumbai, Maharashtra, India •{" "}
        <a href="mailto:privacy@bankverto.com" style={{ textDecoration: "underline" }}>
          privacy@bankverto.com
        </a>{" "}
        • SLA: <strong>72 hours acknowledgment</strong> / <strong>15 days resolution</strong>.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "5. Essential Cookies & Session Storage",
    plainEnglish:
      "We only use strictly necessary HTTP-only session cookies for Supabase authentication and CSRF protection—no third-party advertising trackers.",
    content: (
      <p>
        Bankverto sets strictly necessary authentication cookies (Supabase Auth session tokens) to keep your Personal Finance or CA Workspace session signed in securely. Optional product analytics run only when configured and never record financial amounts, account numbers, or raw statement narrations.
      </p>
    ),
  },
];

const privacyBreadcrumb = breadcrumbSchema([
  { name: "Home", path: "/" },
  { name: "Privacy Policy", path: "/privacy" },
]);

export default async function PrivacyPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(privacyBreadcrumb) }}
      />
      <LegalDocumentLayout
        title="Privacy Policy"
        subtitle="DPDP Act 2023 compliant privacy notice covering Personal Finance and Chartered Accountant workspaces."
        sections={SECTIONS}
      />
    </>
  );
}
