export const revalidate=60;
import ProcessingAvailability from "../../components/ProcessingAvailability";
import {liveBillingReadiness} from '@/lib/billing-readiness';
import Link from 'next/link';
import Brand from '../../components/Brand';
import PublicWorkspacesMenu from '../../components/PublicWorkspacesMenu';
import {ArrowUpRight} from 'lucide-react';
import {createPublicCatalogClient} from '@/lib/supabase/public-catalog';
import PricingCheckout from './PricingCheckout';
import styles from './PricingExperience.module.css';

const CATALOG_CODES=['personal_free','personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_free','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'];

async function loadCatalog(){
 const s=createPublicCatalogClient();
 return Promise.all([
  s.from('billing_plans').select('code,name,family,billing_interval,amount_inr_paise,page_limit,upload_limit,seat_limit,client_limit,active,razorpay_plan_id').in('code',CATALOG_CODES).order('sort_order'),
  s.from('payg_packs').select('code,name,pages,amount_inr_paise,active').order('sort_order')
 ]);
}

export default async function Pricing(){
 // Missing configuration and catalog outages must render an honest unavailable state.
 const [plans,packs]=await loadCatalog().catch(()=>[{data:null,error:true},{data:null,error:true}] as const);
 const paymentReady=!plans.error&&!packs.error&&liveBillingReadiness().ready;
 return <main className={"marketing-shell pricing-shell "+styles.page}>
  <header className={styles.header}><div className={styles.headerInside}>
   <Brand/>
   <nav className={styles.publicNav} aria-label="Product navigation"><Link href="/features">Features</Link><PublicWorkspacesMenu/><Link href="/pricing" aria-current="page">Pricing</Link></nav>
   <div className={styles.headerActions}><Link href="/login">Sign in</Link><Link href="/workspaces" className={styles.workspaceLink}>Open workspace <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
  </div></header>
  <div className={styles.wrap}>
   <ProcessingAvailability/>
   <section className={styles.intro} aria-labelledby="pricing-heading">
    <p className={styles.eyebrow}>PLANS &amp; PRICING</p>
    <h1 id="pricing-heading">Bank Statement Converter <span>Plans for Individuals &amp; CAs.</span></h1>
    <p className={styles.lead}>Compare Personal Finance and CA Workspace plans. All prices and monthly limits come from the current catalog.</p>
   </section>
   <section id="compare-plans" className={styles.checkout} aria-labelledby="compare-heading">
    <h2 id="compare-heading" className={styles.visuallyHidden}>Compare Bankverto plans</h2>
    {plans.error||packs.error?<p role="alert" className="status warn">Plans could not load. Please refresh before making a purchase.</p>:<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>}
   </section>
  </div>
 </main>;
}
