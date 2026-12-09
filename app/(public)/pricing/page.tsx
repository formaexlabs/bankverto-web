import { headers } from "next/headers";
import { publicPageMetadata, pricingPageSchema, safeJsonLd } from "@/lib/seo";
import PricingGrid from "./PricingGrid";

export const metadata = publicPageMetadata({
  path: "/pricing",
  title: "Bankverto Pricing | Bank Statement Converter Plans (Personal & CA)",
  description:
    "Transparent monthly and annual bank statement converter plans in INR and USD for individuals (Free, ₹199, ₹399) and Chartered Accountants (₹999, ₹2,499, ₹4,999 + PAYG packs).",
  keywords: [
    "bank statement converter pricing",
    "free bank statement converter",
    "best bank statement converter software",
    "bulk bank statement converter",
    "TallyPrime converter pricing",
    "Bankverto plans",
  ],
});

export default async function PricingPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <div className="caldera-container" style={{ paddingTop: 112, paddingBottom: 40 }}>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(pricingPageSchema) }}
      />
      <div style={{ textAlign: "center", maxWidth: 820, margin: "0 auto 48px" }}>
        <h1 className="caldera-section-heading">Simple, Isolated Pricing.</h1>
        <p style={{ margin: "16px auto 0", fontSize: 18, maxWidth: 620 }}>
          Personal Finance and CA Practice quotas never overlap. Switch between Monthly and Annual (2 Months Free) anytime.
        </p>
      </div>
      <PricingGrid />
    </div>
  );
}
