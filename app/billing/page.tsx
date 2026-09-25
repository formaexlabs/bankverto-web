import AppNav from '../components/AppNav';
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";

export default async function BillingPage(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:payments}=await supabase.from("payment_transactions").select("id,status,kind,amount_inr_paise,created_at,razorpay_order_id,razorpay_payment_id").eq("user_id",user.id).order("created_at",{ascending:false}).limit(20);
 return <main className="shell dashboard"><AppNav /><div style={{maxWidth:1100,margin:"50px auto"}}><div className="eyebrow">Billing</div><h1>Free access</h1><p className="muted">All Bankverto user-facing features are currently included at no charge. Your personal upload allowance is 5 uploads per calendar month; admin accounts are unlimited.</p><section className="card" style={{marginTop:24}}><div className="eyebrow">Current access</div><h2>Free</h2><p className="status ok">All features enabled</p><p className="muted">There are no active paid plan upgrades or feature paywalls.</p><Link className="btn" href="/pricing">View included features</Link></section><section className="card" style={{marginTop:24}}><h2>Payment history</h2>{(payments||[]).length===0?<p className="muted">No payments recorded.</p>:(payments||[]).map(p=><div key={p.id} style={{display:"flex",justifyContent:"space-between",padding:"12px 0",borderBottom:"1px solid var(--line)"}}><span>{p.kind}</span><span>₹{Math.round(p.amount_inr_paise/100).toLocaleString("en-IN")}</span><span>{p.status}</span></div>)}</section></div></main>;
}
