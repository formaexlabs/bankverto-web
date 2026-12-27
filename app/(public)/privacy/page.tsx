import { headers } from "next/headers";
import Link from "next/link";
import { breadcrumbSchema, publicPageMetadata, safeJsonLd } from "@/lib/seo";
import LegalDocumentLayout, { type LegalSection } from "@/app/components/caldera/LegalDocumentLayout";

export const metadata = publicPageMetadata({
  path: "/privacy",
  title: "Bankverto | Privacy Policy (DPDP Act 2023)",
  description:
    "How Formaexlabs handles Personal Finance and CA client bank statements under India's Digital Personal Data Protection Act, 2023.",
});

const SECTIONS: LegalSection[] = [
  {
    id: "roles",
    title: "1. Who Is Responsible for Your Data",
    plainEnglish:
      "For Personal Finance accounts, Formaexlabs decides how your data is used to run the service. For CA Workspaces, your CA firm remains in charge and Formaexlabs works only on your firm's instructions.",
    content: (
      <>
        <p>
          Bankverto is operated by <strong>Formaexlabs</strong> (Mumbai, Maharashtra, India) in
          line with India&apos;s{" "}
          <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>.
        </p>
        <ul>
          <li>
            <strong>Personal Finance Workspace:</strong> When you upload your own bank or credit
            card statements, Formaexlabs acts as the <strong>Data Fiduciary</strong>. We process
            your statements solely to build your ledger, spending insights, and recurring-bill
            summaries.
          </li>
          <li>
            <strong>CA Workspace:</strong> When a Chartered Accountant, tax practitioner, or firm
            uploads client statements, the <strong>CA or firm is the Data Fiduciary</strong>.
            Formaexlabs acts strictly as a <strong>Data Processor</strong> under our CA Data
            Processing Addendum.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "zero-retention-ai",
    title: "2. What Happens to Uploaded Files & AI Processing",
    plainEnglish:
      "Your original PDF, spreadsheet, or image is stored temporarily in private, encrypted storage and automatically deleted right after your transactions are extracted. AI processing does not store your data or train models on it.",
    content: (
      <>
        <p>
          Supported statement files (PDF, CSV, Excel spreadsheets, OFX, XML, MT940, and JPG/PNG
          images) are placed in private storage protected with industry-standard encryption only
          for as long as it takes to read and verify your transactions.
        </p>
        <ul>
          <li>
            <strong>Automatic Deletion After Reading:</strong> Once all pages of your statement
            are read, checked, and saved to your ledger, the original uploaded file is
            automatically deleted and the deletion time is recorded. If an upload fails or is
            abandoned, it is cleaned up automatically within 24 hours.
          </li>
          <li>
            <strong>Zero-Data-Retention AI Inference:</strong> To read statement pages and turn
            confusing bank narrations into plain descriptions, we use{" "}
            <strong>Cloudflare Workers AI</strong> under zero-data-retention settings. Your page
            images, transaction text, and outputs are not saved by the AI provider, are not logged
            for reuse, and are never used to train AI models.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "privacy-preferences",
    title: "3. Optional Enhanced AI Categorisation",
    plainEnglish:
      "Optional enhanced AI categorisation is off by default. You can turn it on or withdraw your permission anytime in your account Settings, and turning it off stops future expanded processing immediately.",
    content: (
      <>
        <p>
          Creating a Bankverto account does not automatically turn on optional enhanced AI
          categorisation. When you choose to enable it, future statement uploads can use
          additional AI analysis to improve transaction descriptions and category suggestions.
        </p>
        <p>
          You stay in control of this choice at all times. To turn optional enhanced AI on or off
          for future uploads, visit{" "}
          <Link href="/settings#legal">Settings &rarr; Legal &amp; privacy</Link>. Withdrawing
          your permission stops new expanded processing for future uploads, and previously saved
          transactions are not automatically changed.
        </p>
      </>
    ),
  },
  {
    id: "subprocessors",
    title: "4. Trusted Service Providers",
    plainEnglish:
      "We only work with six vetted service providers needed to sign you in, read statements, host the app, take payments, send emails, and run optional usage analytics.",
    content: (
      <div className="legal-table-wrap">
        <table className="workspace-ledger-table legal-table">
          <thead>
            <tr>
              <th>Service Provider</th>
              <th>What They Do</th>
              <th>Information Shared</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Supabase</td>
              <td>Sign-in, isolated database storage, and temporary encrypted upload storage</td>
              <td>Account profile, saved ledger entries, and temporary original file</td>
            </tr>
            <tr>
              <td>Cloudflare Workers AI</td>
              <td>Zero-retention statement reading and plain-English narration cleanup</td>
              <td>Temporary page images and minimised transaction text (not stored)</td>
            </tr>
            <tr>
              <td>Vercel</td>
              <td>Hosting the website and background processing (Mumbai region)</td>
              <td>Encrypted requests and processing tasks while in transit</td>
            </tr>
            <tr>
              <td>Razorpay</td>
              <td>Subscription and pay-as-you-go billing in INR and USD</td>
              <td>Billing details and payment confirmation</td>
            </tr>
            <tr>
              <td>Resend</td>
              <td>Account, verification, and security emails</td>
              <td>Your email address and message details</td>
            </tr>
            <tr>
              <td>PostHog (Optional)</td>
              <td>Product usage analytics (only when configured)</td>
              <td>Anonymous usage events with no financial amounts or bank narrations</td>
            </tr>
          </tbody>
        </table>
      </div>
    ),
  },
  {
    id: "grievance",
    title: "5. Your Rights & Mumbai Grievance Officer",
    plainEnglish:
      "You can view, correct, export, or permanently delete your data at any time. Our Grievance Officer in Mumbai replies within 72 hours and aims to resolve requests within 15 days.",
    content: (
      <>
        <p>
          Under the DPDP Act 2023, you have the right to access your personal data, ask for
          corrections, request deletion, and raise a privacy complaint. Deleting a client in the
          CA Workspace or closing your account permanently removes all related transactions, Tally
          profiles, invoice matches, and temporary export files.
        </p>
        <p>
          <strong>Grievance Officer:</strong> Formaexlabs, Mumbai, Maharashtra, India
          <br />
          <strong>Email:</strong>{" "}
          <a href="mailto:privacy@bankverto.com">privacy@bankverto.com</a>
          <br />
          <strong>Response Commitment:</strong> Acknowledged within <strong>72 hours</strong> and
          resolved within <strong>15 days</strong>.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "6. Essential Cookies & Session Storage",
    plainEnglish:
      "We use only essential, protected sign-in cookies to keep your session secure. We do not use third-party advertising trackers.",
    content: (
      <>
        <p>
          Bankverto uses strictly necessary browser cookies to keep you signed in securely and to
          protect your account against unauthorised requests. These cookies cannot be read by
          page scripts and are not used for advertising.
        </p>
        <p>
          Optional product analytics run only when configured and never record financial amounts,
          bank account numbers, or raw statement text.
        </p>
      </>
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
        subtitle="A clear, DPDP Act 2023 privacy notice covering Personal Finance and Chartered Accountant workspaces."
        sections={SECTIONS}
      />
    </>
  );
}
