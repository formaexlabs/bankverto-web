import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
function money(n:number){return "₹"+n.toLocaleString("en-IN",{maximumFractionDigits:2});}
export default async function Analytics({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspace}=await supabase.from("workspaces").select("id").eq("owner_id",user.id).limit(1).single();
 if(!workspace)return <main className="shell"><h1>Workspace not found</h1></main>;
 const params=await searchParams; const from=params.from&&/^\d{4}-\d{2}-\d{2}$/.test(params.from)?params.from:""; const to=params.to&&/^\d{4}-\d{2}-\d{2}$/.test(params.to)?params.to:"";
 let query=supabase.from("transactions").select("amount,direction,category_id,merchant_name,description,transaction_date").eq("workspace_id",workspace.id).order("transaction_date",{ascending:false}).limit(10000);
 if(from)query=query.gte("transaction_date",from); if(to)query=query.lte("transaction_date",to);
 const {data:rows}=await query; const tx=rows||[]; const debit=tx.filter(x=>x.direction==="debit"),credit=tx.filter(x=>x.direction==="credit");
 const sum=(a:{amount:number|string}[])=>a.reduce((n,x)=>n+Number(x.amount||0),0);
 const catIds=[...new Set(debit.map(x=>x.category_id).filter(Boolean))] as string[];
 const {data:categoryRows}=catIds.length?await supabase.from("categories").select("id,name").in("id",catIds):{data:[]};
 const names=new Map((categoryRows||[]).map(x=>[x.id,x.name])); const category=new Map<string,number>();
 debit.forEach(x=>{const k=names.get(x.category_id||"")||"Uncategorized";category.set(k,(category.get(k)||0)+Number(x.amount||0))});
 const merchants=new Map<string,number>(); debit.forEach(x=>{const k=x.merchant_name||x.description||"Unknown";merchants.set(k,(merchants.get(k)||0)+Number(x.amount||0))});
 const top=[...merchants.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10),cats=[...category.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10);
 return <main className="shell dashboard"><nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><div style={{display:"flex",gap:10}}><Link className="btn" href="/transactions">Transactions</Link><Link className="btn primary" href="/upload">Upload</Link></div></nav>
 <div className="topline"><div><div className="eyebrow">Financial intelligence</div><h1>Analytics</h1><p className="muted">{from||to?"Filtered "+(from||"start")+" to "+(to||"today"):"All available transactions (up to 10,000)"}</p></div></div>
 <form className="card filters" method="get" style={{marginBottom:18}}><label>From <input type="date" name="from" defaultValue={from}/></label><label>To <input type="date" name="to" defaultValue={to}/></label><button className="btn primary" type="submit">Apply</button><Link className="btn" href="/analytics">Clear</Link></form>
 <section className="grid grid3"><div className="card"><div className="eyebrow">Income</div><div className="metric">{money(sum(credit))}</div><p className="muted">{credit.length} credit transactions</p></div><div className="card"><div className="eyebrow">Expenses</div><div className="metric">{money(sum(debit))}</div><p className="muted">{debit.length} debit transactions</p></div><div className="card"><div className="eyebrow">Net cash flow</div><div className="metric">{money(sum(credit)-sum(debit))}</div><p className="muted">{tx.length} transactions analyzed</p></div></section>
 <section className="grid grid2" style={{marginTop:18}}><div className="card"><h2>Top merchants</h2>{top.length?top.map(([name,value])=><div key={name} style={{display:"flex",justifyContent:"space-between",padding:"12px 0",borderBottom:"1px solid #eee"}}><span>{name}</span><strong>{money(value)}</strong></div>):<p className="muted">No debit transactions in this range.</p>}</div><div className="card"><h2>Expense categories</h2>{cats.length?cats.map(([name,value])=><div key={name} style={{display:"flex",justifyContent:"space-between",padding:"12px 0",borderBottom:"1px solid #eee"}}><span>{name}</span><strong>{money(value)}</strong></div>):<p className="muted">No categorized expenses in this range.</p>}</div></section></main>;
}