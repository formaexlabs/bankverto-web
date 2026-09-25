import Link from "next/link";
import {notFound} from "next/navigation";
import {createClient} from "@/lib/supabase/server";

export default async function StatementDetail({params}:{params:Promise<{id:string}>}){
 const {id}=await params; const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser(); if(!user) return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspace}=await supabase.from("workspaces").select("id").eq("owner_id",user.id).eq("workspace_type","personal").limit(1).single();
 if(!workspace) notFound();
 const {data:doc}=await supabase.from("documents").select("id,original_filename,mime_type,byte_size,status,error_code,error_message,created_at,updated_at").eq("id",id).eq("workspace_id",workspace.id).single();
 if(!doc) notFound();
 const {data:job}=await supabase.from("processing_jobs").select("id,status,progress,stage,attempts,error_code,error_message,started_at,completed_at").eq("document_id",id).single();
 const {count}=await supabase.from("transactions").select("id",{count:"exact",head:true}).eq("document_id",id);
 const {data:transactions}=await supabase.from("transactions").select("id,transaction_date,merchant_raw,merchant_name,description,amount,currency,direction,confidence,review_required,category_id").eq("document_id",id).order("transaction_date",{ascending:false}).limit(100);
 const categoryIds=[...new Set((transactions||[]).map(t=>t.category_id).filter(Boolean))];
 const {data:categories}=categoryIds.length ? await supabase.from("categories").select("id,name").in("id",categoryIds) : {data:[]};
 const categoryNames=new Map((categories||[]).map(c=>[c.id,c.name]));
 return <main className="shell dashboard"><nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><div style={{display:"flex",gap:10}}><Link className="btn" href="/dashboard">Dashboard</Link><Link className="btn primary" href="/transactions">Transactions</Link></div></nav>
 <div className="topline"><div><div className="eyebrow">Statement</div><h1>{doc.original_filename}</h1><p className="muted">Uploaded {new Date(doc.created_at).toLocaleString()}</p></div><span className={"status "+(doc.status==="completed"?"ok":doc.status==="failed"?"warn":"")}>{doc.status.replace("_"," ")}</span></div>
 <section className="grid grid3"><div className="card"><div className="eyebrow">Transactions</div><div className="metric">{count??0}</div></div><div className="card"><div className="eyebrow">File size</div><div className="metric">{Math.max(1,Math.round(doc.byte_size/1024))} KB</div></div><div className="card"><div className="eyebrow">Processing</div><div className="metric">{job?.progress??(doc.status==="completed"?100:0)}%</div>{job?.stage&&<p className="muted">{job.stage}</p>}</div></section>
 {(doc.error_message||job?.error_message)&&<div className="card" style={{marginTop:18}}><h2>Processing issue</h2><p>{doc.error_message||job?.error_message}</p><p className="muted">{doc.error_code||job?.error_code||"PROCESSING_ERROR"}</p></div>}
 <div className="card" style={{marginTop:18}}><div className="section-head"><h2>Transactions</h2><span className="muted">Showing up to 100 latest rows</span></div>
 {transactions?.length ? <div style={{overflowX:"auto"}}><table className="table"><thead><tr><th>Date</th><th>Merchant</th><th>Description</th><th>Amount</th><th>Category</th><th>Review</th></tr></thead><tbody>{transactions.map(t=><tr key={t.id}><td>{t.transaction_date}</td><td>{t.merchant_name||t.merchant_raw||"—"}</td><td>{t.description||"—"}</td><td>{t.direction==="debit"?"−":"+"}{t.amount} {t.currency}</td><td>{categoryNames.get(t.category_id)||"Uncategorized"}</td><td>{t.review_required?"Review":"—"}</td></tr>)}</tbody></table></div> : <p className="muted">No transactions have been processed for this statement yet.</p>}</div>
 <div className="card" style={{marginTop:18}}><div className="section-head"><h2>Actions</h2><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn primary" href="/transactions">Open transaction ledger</Link><a className="btn" href="/api/export/ca">CA Ledger</a></div></div><p className="muted">Job attempts: {job?.attempts??0}{job?.completed_at ? " · Completed "+new Date(job.completed_at).toLocaleString() : ""}</p></div>
 </main>
}
