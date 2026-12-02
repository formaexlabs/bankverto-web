export const revalidate=60;
import ProcessingAvailability from "../../components/ProcessingAvailability";
import {liveBillingReadiness} from '@/lib/billing-readiness';
import Link from 'next/link';
import {headers} from 'next/headers';
import {PUBLIC_SITE_ORIGIN,safeJsonLd} from '@/lib/seo';
import {createPublicCatalogClient} from '@/lib/supabase/public-catalog';
import PricingCheckout from './PricingCheckout';

const CATALOG_CODES=['personal_free','personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_free','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'];

async function loadCatalog(){
 const s=createPublicCatalogClient();
 return Promise.all([
  s.from('billing_plans').select('code,name,family,billing_interval,amount_inr_paise,page_limit,upload_limit,seat_limit,client_limit,active,razorpay_plan_id').in('code',CATALOG_CODES).order('sort_order'),
  s.from('payg_packs').select('code,name,pages,amount_inr_paise,active').order('sort_order')
 ]);
}

export default async function Pricing(){
 const nonce=(await headers()).get('x-nonce')||undefined;
 const schema={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:PUBLIC_SITE_ORIGIN+'/'},{'@type':'ListItem',position:2,name:'Pricing',item:PUBLIC_SITE_ORIGIN+'/pricing'}]};
 // Missing configuration and catalog outages must render an honest unavailable state.
 const [plans,packs]=await loadCatalog().catch(()=>[{data:null,error:true},{data:null,error:true}] as const);
 const paymentReady=!plans.error&&!packs.error&&liveBillingReadiness().ready;
 return <main className="bv2-main pricing-page">
  <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(schema)}}/>
  <section className="bv2-panel bv2-pricing-hero" aria-labelledby="pricing-heading">
   <p className="bv2-eyebrow">Plans &amp; pricing</p>
   <h1 id="pricing-heading">Pick the workspace. Pay for the pages you process.</h1>
   <p className="bv2-lead">Compare Personal Finance and CA Workspace plans, priced from the live catalog. Limits shown below are the limits enforced in the app.</p>
  </section>
  <div className="bv2-pricing-body">
   <ProcessingAvailability/>
   <section id="compare-plans" aria-labelledby="compare-heading">
    <h2 id="compare-heading" className="bv2-sr-only">Compare Bankverto plans</h2>
    {plans.error||packs.error?<p role="alert" className="status warn">Plans could not load. Please refresh before making a purchase.</p>:<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>}
   </section>
   <section className="bv2-panel bv2-pricing-notes" aria-labelledby="plan-notes"><h2 id="plan-notes">Which one fits?</h2>
    <div>
     <article><h3>Personal</h3><p>Import your own statements, review transactions, and keep track of recurring payments.</p><Link href="/personal">See the Personal workspace →</Link></article>
     <article><h3>CA Workspace</h3><p>Client records, invoice matching, ledger mapping and experimental Tally XML export for a practice.</p><Link href="/ca">See the CA workspace →</Link></article>
     <article><h3>Refunds &amp; cancellation</h3><p>Plan changes, cancellation and refunds are covered in the Terms.</p><Link href="/terms#refunds">Read the policy →</Link></article>
    </div>
   </section>
  </div>
 </main>;
}
