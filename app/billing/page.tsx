import AppNav from '../components/AppNav';
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";

export default async function BillingPage(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:payments}=await supabase.from("payment_transactions").select("id,status,kind,amount_inr_paise,created_at,razorpay_order_id,razorpay_payment_id").eq("user_id",user.id).order("created_at",{ascending:false}).limit(20);
 return <main className="shell dashboard"><AppNav /><div className="account-panel billing-panel"><div className="eyebrow">Account / billing</div><h1>Billing & usage</h1><p className="muted">See your current access and payment history in one place.</p><div className="grid grid2"><section className="card"><div className="eyebrow">Current access</div><h2>Free</h2><p className="muted">Five uploads per calendar month. Paid subscriptions are not available for checkout yet.</p><Link className="btn" href="/pricing">Explore plans</Link></section><section className="card"><div className="eyebrow">Your workspaces</div><h2>Personal & CA</h2><p className="muted">Choose the workspace whose documents and usage you want to review.</p><Link className="btn" href="/workspaces">Switch workspace</Link></section></div><section className="card" style={{marginTop:18}}><h2>Payment history</h2>{(payments||[]).length===0?<p className="muted">No payments recorded.</p>:<div className="table-wrap"><table className="table"><thead><tr><th>Type</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>{(payments||[]).map(p=><tr key={p.id}><td>{p.kind}</td><td>₹{Math.round(p.amount_inr_paise/100).toLocaleString("en-IN")}</td><td>{p.status}</td><td>{new Date(p.created_at).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div>}</section></div></main>;
}
