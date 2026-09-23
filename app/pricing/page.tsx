import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import PricingCheckout from "./PricingCheckout";

export default async function PricingPage(){
 const supabase=await createClient();
 const {data:plans}=await supabase.from("billing_plans").select("code,name,family,billing_interval,amount_inr_paise,page_limit,upload_limit,seat_limit,client_limit,features,badge").eq("active",true).order("sort_order");
 const {data:packs}=await supabase.from("payg_packs").select("code,name,pages,amount_inr_paise").eq("active",true).order("sort_order");
 return <main className="shell dashboard"><nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><div style={{display:"flex",gap:10}}><Link className="btn" href="/login">Sign in</Link><Link className="btn primary" href="/upload">Try Free</Link></div></nav><div style={{maxWidth:1200,margin:"50px auto"}}><div className="eyebrow">Bankverto pricing</div><h1 style={{fontSize:56,letterSpacing:"-.05em"}}>Plans built around your workload.</h1><p className="muted" style={{maxWidth:760}}>Personal Finance and CA Workspace are separate products. PAYG pages are separate from recurring CA quotas.</p><PricingCheckout plans={plans||[]} packs={packs||[]}/></div></main>;
}