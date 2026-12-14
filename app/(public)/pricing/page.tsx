import { headers } from "next/headers";
import { publicPageMetadata, pricingPageSchema, safeJsonLd } from "@/lib/seo";
import PricingGrid from "./PricingGrid";

export const metadata = publicPageMetadata({
  path: "/pricing",
  title: "Bankverto Pricing — Free & Paid Bank Statement Converter Plans",
  description:
    "Start with our free bank statement converter (50 pages/month). Compare transparent INR and USD plans for Personal Finance and Chartered Accountant practices.",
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
