import { headers } from "next/headers";
import { billingBridge } from "@/lib/billing-bridge";
import { loadBillingCatalog } from "@/lib/billing-catalog";
import { liveBillingReadiness } from "@/lib/billing-readiness";
import type { CurrencyCatalog } from "@/lib/currencies";
import { pricingMetadata, pricingPageSchema, safeJsonLd } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import PricingGrid from "./PricingGrid";

export const metadata = pricingMetadata;
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const readiness = liveBillingReadiness();
  const supabase = await createClient();
  const [{ data: { user } }, catalog] = await Promise.all([
    supabase.auth.getUser(),
    loadBillingCatalog(supabase),
  ]);

  let usdAvailable = false;
  try {
    const currencyCatalog = await billingBridge<CurrencyCatalog>({ action: "currency_catalog" });
    usdAvailable = Boolean(
      currencyCatalog?.plans && Object.values(currencyCatalog.plans).some((entry) => Boolean(entry?.USD)),
    );
  } catch {
    usdAvailable = false;
  }

  return (
    <div className="caldera-container" style={{ paddingTop: 112, paddingBottom: 40 }}>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(pricingPageSchema) }}
      />
      <div style={{ textAlign: "center", maxWidth: 820, margin: "0 auto 48px" }}>
        <h1 id="pricing-heading" className="caldera-section-heading">Simple, isolated pricing</h1>
        <p style={{ margin: "16px auto 0", fontSize: 18, maxWidth: 620 }}>
          Personal Finance and CA Practice quotas never overlap. Switch between monthly and annual billing anytime.
        </p>
      </div>
      <PricingGrid
        initialPlans={catalog.plans}
        initialPacks={catalog.packs}
        catalogError={catalog.error}
        isSignedIn={Boolean(user)}
        initialUsdAvailable={usdAvailable}
        initialReadinessReady={readiness.ready}
      />
    </div>
  );
}
