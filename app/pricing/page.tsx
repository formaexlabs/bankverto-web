export const revalidate=60;
import ProcessingAvailability from "../components/ProcessingAvailability";
import {liveBillingReadiness} from '@/lib/billing-readiness';
import Link from 'next/link';
import Brand from '../components/Brand';
import {createPublicCatalogClient} from '@/lib/supabase/public-catalog';
import PricingCheckout from './PricingCheckout';
const CATALOG_CODES=['personal_free','personal_plus','personal_pro','personal_plus_annual','personal_pro_annual','ca_free','ca_solo','ca_practice','ca_firm','ca_solo_annual','ca_practice_annual','ca_firm_annual'];
export default async function Pricing(){const s=createPublicCatalogClient();const [plans,packs]=await Promise.all([s.from('billing_plans').select('code,name,family,billing_interval,amount_inr_paise,page_limit,upload_limit,seat_limit,client_limit,active,razorpay_plan_id').in('code',CATALOG_CODES).order('sort_order'),s.from('payg_packs').select('code,name,pages,amount_inr_paise,active').order('sort_order')]);const paymentReady=liveBillingReadiness().ready;return <main className="marketing-shell pricing-shell"><header className="marketing-nav"><Brand/><nav className="marketing-links"><Link href="/">Home</Link><Link href="/pricing" aria-current="page">Pricing</Link></nav><div className="marketing-actions"><Link className="btn primary" href="/workspaces">Open workspace</Link></div></header><div className="pricing-content"><ProcessingAvailability/><h1>Plans for your statements.</h1><p className="muted">Choose Personal Finance for your own statements or a CA Workspace for client records.</p>{plans.error?<p role="alert" className="status warn">Plans could not load. Please refresh before making a purchase.</p>:<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>}</div></main>}
