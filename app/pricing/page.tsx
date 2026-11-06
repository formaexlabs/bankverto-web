export const revalidate=60;
import ProcessingAvailability from "../components/ProcessingAvailability";
import {liveBillingReadiness} from '@/lib/billing-readiness';
import Link from 'next/link';
import Brand from '../components/Brand';
import PublicWorkspacesMenu from '../components/PublicWorkspacesMenu';
import {ArrowRight,ArrowUpRight,CheckCircle2,ChevronRight,Landmark,Users,WalletCards} from 'lucide-react';
import {createPublicCatalogClient} from '@/lib/supabase/public-catalog';
import PricingCheckout from './PricingCheckout';
import styles from './PricingExperience.module.css';
import BenefitReveal from '../components/BenefitReveal';

const CATALOG_CODES=['personal_free','personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_free','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'];
export default async function Pricing(){
 const s=createPublicCatalogClient();
 const [plans,packs]=await Promise.all([
  s.from('billing_plans').select('code,name,family,billing_interval,amount_inr_paise,page_limit,upload_limit,seat_limit,client_limit,active,razorpay_plan_id').in('code',CATALOG_CODES).order('sort_order'),
  s.from('payg_packs').select('code,name,pages,amount_inr_paise,active').order('sort_order')
 ]);
 const paymentReady=liveBillingReadiness().ready;
 return <main className={"marketing-shell pricing-shell "+styles.page}>
  <header className={styles.header}><div className={styles.headerInside}><Brand/><nav className={styles.publicNav} aria-label="Product navigation"><Link href="/features">Features</Link><PublicWorkspacesMenu/><Link href="/pricing" aria-current="page">Pricing</Link></nav><div className={styles.headerActions}><Link href="/login">Sign in</Link><Link href="/workspaces" className={styles.workspaceLink}>Open workspace <ArrowUpRight size={15} aria-hidden="true"/></Link></div></div></header>
  <div className={styles.wrap}>
   <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href="/">Home</Link><ChevronRight size={14} aria-hidden="true"/><span aria-current="page">Pricing</span></nav>
   <ProcessingAvailability/>
   <section className={styles.cover} aria-labelledby="pricing-heading">
    <div className={styles.coverText}><p className={styles.overline}>PERSONAL & PRACTICE PLANS</p><h1 id="pricing-heading">A clearer plan for <em>your kind of work.</em></h1><p>Just your own finances? Or statements for many clients? Compare the plans that fit, then check the actual price and limits before choosing.</p>
     <a href="#compare-plans" className={styles.primaryAction}>Compare available plans <ArrowRight size={18} aria-hidden="true"/></a>
     <p className={styles.coverFoot}><CheckCircle2 size={16} aria-hidden="true"/> Free options shown alongside paid plans · Currency and availability are checked at checkout</p>
    </div>
    <div className={styles.coverArt} aria-label="Illustrative Personal and CA plan categories, not prices">
     <div className={styles.artTop}><span>FIND YOUR FIT</span><small>ILLUSTRATED GUIDE</small></div>
     <div className={styles.artCards}>
      <div className={styles.artPersonal}><span><WalletCards size={28} aria-hidden="true"/></span><div><strong>Personal Finance</strong><small>Understand and plan your own money</small></div><b>01</b></div>
      <div className={styles.artCa}><span><Users size={28} aria-hidden="true"/></span><div><strong>CA Workspace</strong><small>Keep client work organised</small></div><b>02</b></div>
     </div>
     <div className={styles.artFoot}><Landmark size={17} aria-hidden="true"/><span>Different needs. Separate workspace allowances.</span></div>
    </div>
   </section>
   <section id="compare-plans" className={styles.checkout} aria-labelledby="compare-heading">
    <div className={styles.checkoutHeading}><p className={styles.overline}>THE DETAILS, WITHOUT THE GUESSWORK</p><h2 id="compare-heading">Find a plan that works for you.</h2><p>Switch between Personal Finance and CA plans below. Prices and eligible features come from Bankverto’s current billing catalog.</p></div>
    {plans.error?<p role="alert" className="status warn">Plans could not load. Please refresh before making a purchase.</p>:<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>}
   </section>
   <BenefitReveal tone="warm" text="Choose what you need today. See the limits before you pay."/>
   <div className={styles.bottomNote}><CheckCircle2 size={19} aria-hidden="true"/><p>Review the upload limits, page capacity, plan period and final checkout currency before authorising payment. Paid features are offered only when payment readiness is confirmed.</p><Link href="/refunds">Refunds & cancellation <ArrowUpRight size={16} aria-hidden="true"/></Link></div>
  </div>
 </main>;
}
