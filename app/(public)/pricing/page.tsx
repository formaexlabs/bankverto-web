import { createClient } from "@supabase/supabase-js";
import { billingBridge } from "@/lib/billing-bridge";
import { loadBillingCatalog, type PublicBillingCatalog } from "@/lib/billing-catalog";
import { liveBillingReadiness } from "@/lib/billing-readiness";
import type { CurrencyCatalog } from "@/lib/currencies";
import { pricingMetadata, pricingPageSchema, safeJsonLd } from "@/lib/seo";
import PricingGrid from "./PricingGrid";

export const metadata = pricingMetadata;
export const revalidate = 300;

async function loadPublicCatalog(): Promise<PublicBillingCatalog> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return { plans: [], packs: [], error: true };
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return loadBillingCatalog(supabase);
}

export default async function PricingPage() {
  const readiness = liveBillingReadiness();
  const catalog = await loadPublicCatalog();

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
        isSignedIn={false}
        initialUsdAvailable={usdAvailable}
        initialReadinessReady={readiness.ready}
      />
    </div>
  );
}
