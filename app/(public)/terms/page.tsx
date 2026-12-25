import { headers } from "next/headers";
import { breadcrumbSchema, publicPageMetadata, safeJsonLd } from "@/lib/seo";
import LegalDocumentLayout, { type LegalSection } from "@/app/components/caldera/LegalDocumentLayout";

export const metadata = publicPageMetadata({
  path: "/terms",
  title: "Bankverto | Terms of Service",
  description:
    "Terms of Service for Bankverto operated by Formaexlabs (Mumbai, India), covering eligibility, CA authorization, billing, refunds, and liability.",
});

const SECTIONS: LegalSection[] = [
  {
    id: "eligibility",
    title: "1. Eligibility & CA Client Authorization",
    plainEnglish:
      "You must be at least 18 years old to create an account. Chartered Accountants warrant they have client authorization before uploading client statements.",
    content: (
      <ul>
        <li>
          <strong>18+ Age Confirmation:</strong> By signing up, you confirm you are at least 18 years of age and legally competent to enter into a binding agreement under Indian law.
        </li>
        <li>
          <strong>CA Client Authorization Warranty:</strong> If you use the CA Workspace, you represent and warrant that you hold valid written or statutory authorization from each client whose bank statements, PAN/GSTIN, or invoices you upload.
        </li>
      </ul>
    ),
  },
  {
    id: "assistive-software",
    title: "2. Assistive Software Disclaimer",
    plainEnglish:
      "Bankverto structures statements and verifies running-balance math, but you and your Chartered Accountant retain final responsibility for statutory filings and Tally imports.",
    content: (
      <p>
        Bankverto is assistive financial data-structuring software. While our pipeline performs row-by-row balance math verification and flags discrepancies for review, AI-extracted descriptions, categories, and suggested Tally ledgers do not constitute tax, audit, or legal advice. The user or Chartered Accountant retains sole responsibility for reviewing flagged entries before filing ITR, GST, or importing vouchers into TallyPrime.
      </p>
    ),
  },
  {
    id: "billing-refunds",
    title: "3. Razorpay Billing, Cancellation & Refunds",
    plainEnglish:
      "Subscriptions renew automatically until cancelled. Verified billing errors are refunded within 5–7 business days; consumed page quotas and PAYG packs are non-refundable.",
    content: (
      <ul>
        <li>
          <strong>Subscriptions:</strong> Personal and CA subscriptions are billed monthly or annually via Razorpay. Cancelling stops future renewals while preserving access through the end of the current billing period.
        </li>
        <li>
          <strong>Plan Changes (Upgrades &amp; Downgrades):</strong> Upgrading to a higher tier takes effect immediately and charges the new plan price with <strong>no proration</strong> or credit for unused time on the previous period; the prior subscription is cancelled once the new one activates. When switching to a lower tier in place, the downgrade and its lower limits apply immediately.
        </li>
        <li>
          <strong>PAYG Page Packs:</strong> CA PAYG packs (<code>500</code>, <code>2,000</code>, <code>5,000</code> pages) remain valid for 12 months from purchase.
        </li>
        <li>
          <strong>Refund Policy:</strong> The price, billing interval, renewal schedule, and limits shown at checkout apply to a purchase. Verified duplicate charges or technical billing errors are refunded to the original payment method within <strong>5–7 business days</strong>. Consumed monthly quotas and consumed PAYG page packs are non-refundable.
        </li>
      </ul>
    ),
  },
  {
    id: "liability",
    title: "4. Limitation of Liability & Governing Law",
    plainEnglish:
      "Our aggregate liability is capped at the greater of 3 months of fees paid or ₹5,000, governed by the laws of India with courts in Mumbai having exclusive jurisdiction.",
    content: (
      <p>
        To the maximum extent permitted by law, Formaexlabs&apos; aggregate liability arising out of or relating to the service shall not exceed the greater of (a) the total fees paid by you in the <strong>3 months</strong> immediately preceding the claim, or (b) <strong>₹5,000</strong>. These Terms are governed by the laws of India, and courts in <strong>Mumbai, Maharashtra</strong> shall have exclusive jurisdiction.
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
        subtitle="Clear commercial terms for Personal Finance and Chartered Accountant users operated by Formaexlabs."
        sections={SECTIONS}
      />
    </>
  );
}
