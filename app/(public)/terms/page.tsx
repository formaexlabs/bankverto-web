import { headers } from "next/headers";
import { breadcrumbSchema, publicPageMetadata, safeJsonLd } from "@/lib/seo";
import LegalDocumentLayout, { type LegalSection } from "@/app/components/caldera/LegalDocumentLayout";

export const metadata = publicPageMetadata({
  path: "/terms",
  title: "Bankverto | Terms of Service",
  description:
    "Terms of Service for Bankverto operated by Formaexlabs (Mumbai, India), covering eligibility, CA authorisation, billing, refunds, and liability.",
});

const SECTIONS: LegalSection[] = [
  {
    id: "eligibility",
    title: "1. Eligibility & CA Client Authorisation",
    plainEnglish:
      "You must be at least 18 years old to open an account. Chartered Accountants confirm they have permission from each client before uploading client statements.",
    content: (
      <ul>
        <li>
          <strong>18+ Age Confirmation:</strong> By creating an account, you confirm that you
          are at least 18 years old and legally able to enter into a binding agreement under Indian
          law.
        </li>
        <li>
          <strong>CA Client Authorisation:</strong> If you use the CA Workspace, you confirm that
          you hold valid written or statutory permission from each client whose bank statements,
          tax identifiers (PAN/GSTIN), or invoices you upload.
        </li>
      </ul>
    ),
  },
  {
    id: "assistive-software",
    title: "2. Assistive Software Disclaimer",
    plainEnglish:
      "Bankverto organises statements and checks running-balance maths for you, but you and your Chartered Accountant remain responsible for final filings and Tally imports.",
    content: (
      <>
        <p>
          Bankverto is assistive software designed to turn raw bank statements into structured
          ledgers. We check each row&apos;s balance calculation and highlight anything that looks
          unusual for your review.
        </p>
        <p>
          Extracted descriptions, suggested categories, and Tally ledger mappings are not tax,
          audit, or legal advice. You or your Chartered Accountant should always review flagged
          entries before filing ITR or GST returns, or importing vouchers into TallyPrime.
        </p>
      </>
    ),
  },
  {
    id: "billing-refunds",
    title: "3. Razorpay Billing, Cancellation & Refunds",
    plainEnglish:
      "Subscriptions renew automatically until you cancel. Verified billing errors are refunded within 5–7 business days; used monthly quotas and used page packs are non-refundable.",
    content: (
      <ul>
        <li>
          <strong>Subscriptions:</strong> Personal and CA subscriptions are billed monthly or
          annually through Razorpay. You can cancel anytime to stop future renewals, and you keep
          access until the end of your current paid period.
        </li>
        <li>
          <strong>Plan Changes:</strong> Upgrading to a higher plan starts right away at the new
          plan price with <strong>no partial-period credit or refund</strong> for unused time on
          the previous plan; your old subscription is cancelled once the new one becomes active.
          Switching to a lower plan in place applies the new plan and its lower limits right
          away.
        </li>
        <li>
          <strong>Pay-As-You-Go Page Packs:</strong> One-time extra page packs are available on
          Personal and CA plans (including Free); see the active packs listed on{" "}
          <a href="/pricing">/pricing</a>. Purchased page packs remain valid for 12 months from the
          date of purchase and are deducted after your monthly quota (FIFO by earliest expiry).
        </li>
        <li>
          <strong>Refund Policy:</strong> The price, billing cycle, renewal terms, and limits
          shown at checkout apply to your purchase. Verified duplicate charges or technical
          billing errors are refunded to your original payment method within{" "}
          <strong>5–7 business days</strong>. Monthly quotas and page packs that have already
          been used are non-refundable.
        </li>
      </ul>
    ),
  },
  {
    id: "liability",
    title: "4. Limitation of Liability & Governing Law",
    plainEnglish:
      "Our total liability is capped at the greater of 3 months of fees paid or ₹5,000. These terms follow Indian law, with exclusive jurisdiction in Mumbai courts.",
    content: (
      <p>
        To the maximum extent allowed by law, Formaexlabs&apos; total liability for any claim
        relating to Bankverto will not exceed the greater of (a) the total fees you paid in the{" "}
        <strong>3 months</strong> before the claim, or (b) <strong>₹5,000</strong>. These Terms
        are governed by the laws of India, and courts in <strong>Mumbai, Maharashtra</strong>{" "}
        have exclusive jurisdiction.
      </p>
    ),
  },
];

const termsBreadcrumb = breadcrumbSchema([
  { name: "Home", path: "/" },
  { name: "Terms of Service", path: "/terms" },
]);

export default async function TermsPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(termsBreadcrumb) }}
      />
      <LegalDocumentLayout
        title="Terms of Service"
        subtitle="Clear, straightforward terms for Personal Finance and Chartered Accountant users operated by Formaexlabs."
        sections={SECTIONS}
      />
    </>
  );
}
