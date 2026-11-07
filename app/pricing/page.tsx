export const revalidate=60;
import ProcessingAvailability from "../components/ProcessingAvailability";
import {liveBillingReadiness} from '@/lib/billing-readiness';
import Link from 'next/link';
import Brand from '../components/Brand';
import PublicWorkspacesMenu from '../components/PublicWorkspacesMenu';
import {ArrowRight,ArrowUpRight,ChevronRight,CheckCircle2,WalletCards,BriefcaseBusiness} from 'lucide-react';
import {createPublicCatalogClient} from '@/lib/supabase/public-catalog';
import PricingCheckout from './PricingCheckout';
import styles from './PricingExperience.module.css';

const CATALOG_CODES=['personal_free','personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_free','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'];

export default async function Pricing(){
 const s=createPublicCatalogClient();
 const [plans,packs]=await Promise.all([
  s.from('billing_plans').select('code,name,family,billing_interval,amount_inr_paise,page_limit,upload_limit,seat_limit,client_limit,active,razorpay_plan_id').in('code',CATALOG_CODES).order('sort_order'),
  s.from('payg_packs').select('code,name,pages,amount_inr_paise,active').order('sort_order')
 ]);
 const paymentReady=liveBillingReadiness().ready;
 return <main className={"marketing-shell pricing-shell "+styles.page}>
  <header className={styles.header}><div className={styles.headerInside}>
   <Brand/>
   <nav className={styles.publicNav} aria-label="Product navigation"><Link href="/features">Features</Link><PublicWorkspacesMenu/><Link href="/pricing" aria-current="page">Pricing</Link></nav>
   <div className={styles.headerActions}><Link href="/login">Sign in</Link><Link href="/workspaces" className={styles.workspaceLink}>Open workspace <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
  </div></header>
  <div className={styles.wrap}>
   <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link href="/">Home</Link><ChevronRight size={14} aria-hidden="true"/><span aria-current="page">Pricing</span></nav>
   <ProcessingAvailability/>
   <section className={styles.intro} aria-labelledby="pricing-heading">
    <div className={styles.introCopy}>
     <p className={styles.eyebrow}>BANKVERTO PRICING</p>
     <h1 id="pricing-heading">The right tools for <span>the work you do.</span></h1>
     <p className={styles.lead}>Manage your own money or work across client statements. Choose your workspace first; then compare the features, monthly limits and prices that apply to it.</p>
     <a href="#compare-plans" className={styles.mainAction}>Explore plans <ArrowRight size={17} aria-hidden="true"/></a>
     <p className={styles.introFoot}>A Free plan is available in both workspaces. Paid prices and checkout currencies are confirmed from the current catalog.</p>
    </div>
    <aside className={styles.paths} aria-label="Choose which workspace to compare">
     <p className={styles.pathHeading}>01 / CHOOSE YOUR WORKSPACE</p>
     <Link className={styles.path} href="/pricing?family=personal#compare-plans">
      <span className={styles.pathIcon}><WalletCards size={21} aria-hidden="true"/></span>
      <span className={styles.pathText}><strong>Personal Finance</strong><small>For your accounts, budgets and spending</small></span>
      <ArrowUpRight size={19} aria-hidden="true"/>
     </Link>
     <Link className={styles.path} href="/pricing?family=ca#compare-plans">
      <span className={styles.pathIcon}><BriefcaseBusiness size={21} aria-hidden="true"/></span>
      <span className={styles.pathText}><strong>CA Workspace</strong><small>For client statements and practice workflows</small></span>
      <ArrowUpRight size={19} aria-hidden="true"/>
     </Link>
     <div className={styles.pathFoot}><CheckCircle2 size={17} aria-hidden="true"/><p>Personal and CA allowances are separate. Choose the workspace you actually use.</p></div>
    </aside>
   </section>
   <section id="compare-plans" className={styles.checkout} aria-labelledby="compare-heading">
    <div className={styles.checkoutHeading}>
     <p className={styles.eyebrow}>COMPARE THE OPTIONS</p>
     <h2 id="compare-heading">Know what’s included before you choose.</h2>
     <p>Each plan shows its real upload and processing-page allowance. Switch between monthly and yearly billing to see the available prices.</p>
    </div>
    {plans.error?<p role="alert" className="status warn">Plans could not load. Please refresh before making a purchase.</p>:<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>}
   </section>
   <div className={styles.bottomNote}><CheckCircle2 size={19} aria-hidden="true"/><p>Limits reset monthly, including on yearly plans. Check the final currency and full terms before authorising a payment.</p><Link href="/refunds">Refunds &amp; cancellation <ArrowUpRight size={16} aria-hidden="true"/></Link></div>
  </div>
 </main>;
}
