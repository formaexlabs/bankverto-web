import Link from "next/link";
import {createClient} from "@/lib/supabase/server";

export default async function Analytics(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspace}=await supabase.from("workspaces").select("id").eq("owner_id",user.id).limit(1).single();
 if(!workspace)return <main className="shell"><h1>Workspace not found</h1></main>;
 const {data:rows}=await supabase.from("transactions").select("amount,direction,category_id,merchant_name,description,transaction_date").eq("workspace_id",workspace.id).limit(10000);
 const tx=rows||[]; const debit=tx.filter(x=>x.direction==="debit"),credit=tx.filter(x=>x.direction==="credit");
 const sum=(a:{amount:number}[])=>a.reduce((n,x)=>n+Number(x.amount||0),0);
 const category=new Map<string,number>(); debit.forEach(x=>{const k=x.category_id||"Uncategorized";category.set(k,(category.get(k)||0)+Number(x.amount||0))});
 const merchants=new Map<string,number>(); debit.forEach(x=>{const k=x.merchant_name||x.description||"Unknown";merchants.set(k,(merchants.get(k)||0)+Number(x.amount||0))});
 const top=[...merchants.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10);
 const cats=[...category.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10);
 return <main className="shell dashboard"><nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><div style={{display:"flex",gap:10}}><Link className="btn" href="/transactions">Transactions</Link><Link className="btn primary" href="/upload">Upload</Link></div></nav>
 <div className="topline"><div><div className="eyebrow">Financial intelligence</div><h1>Analytics</h1></div></div>
 <section className="grid grid3"><div className="card"><div className="eyebrow">Income</div><div className="metric">₹{sum(credit).toLocaleString("en-IN",{maximumFractionDigits:2})}</div><p className="muted">{credit.length} credit transactions</p></div><div className="card"><div className="eyebrow">Expenses</div><div className="metric">₹{sum(debit).toLocaleString("en-IN",{maximumFractionDigits:2})}</div><p className="muted">{debit.length} debit transactions</p></div><div className="card"><div className="eyebrow">Net cash flow</div><div className="metric">₹{(sum(credit)-sum(debit)).toLocaleString("en-IN",{maximumFractionDigits:2})}</div><p className="muted">{tx.length} transactions analyzed</p></div></section>
 <section className="grid grid2" style={{marginTop:18}}><div className="card"><h2>Top merchants</h2>{top.length?top.map(([name,value])=><div key={name} style={{display:"flex",justifyContent:"space-between",padding:"12px 0",borderBottom:"1px solid #eee"}}><span>{name}</span><strong>₹{value.toLocaleString("en-IN",{maximumFractionDigits:2})}</strong></div>):<p className="muted">No debit transactions yet.</p>}</div>
 <div className="card"><h2>Expense categories</h2>{cats.length?cats.map(([name,value])=><div key={name} style={{display:"flex",justifyContent:"space-between",padding:"12px 0",borderBottom:"1px solid #eee"}}><span>{name}</span><strong>₹{value.toLocaleString("en-IN",{maximumFractionDigits:2})}</strong></div>):<p className="muted">No categorized expenses yet.</p>}</div></section>
 </main>
}