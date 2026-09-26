import Link from "next/link";
import {notFound} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import AppNav from "../../components/AppNav";
import ProcessingStatus from "../../components/ProcessingStatus";
import {directionLabel,identityRole,railLabel,typeLabel} from "@/lib/transaction-identity";

export default async function StatementDetail({params}:{params:Promise<{id:string}>}){
 const {id}=await params; const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser(); if(!user) return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspace}=await supabase.from("workspaces").select("id").eq("owner_id",user.id).eq("workspace_type","personal").limit(1).single();
 if(!workspace) notFound();
 const {data:doc}=await supabase.from("documents").select("id,original_filename,mime_type,byte_size,status,error_code,error_message,created_at,updated_at").eq("id",id).eq("workspace_id",workspace.id).single();
 if(!doc) notFound();
 const {data:job}=await supabase.from("processing_jobs").select("id,status,progress,stage,attempts,error_code,error_message,started_at,completed_at").eq("document_id",id).single();
 const {count}=await supabase.from("transactions").select("id",{count:"exact",head:true}).eq("document_id",id);
 const {data:transactions}=await supabase.from("transactions").select("id,transaction_date,value_date,transaction_time,bank_reference,running_balance,statement_sequence,source_page,source_row,merchant_raw,merchant_name,description,amount,currency,direction,confidence,review_required,category_id,transaction_label,transaction_type,payment_rail,identity_type").eq("document_id",id).order("statement_sequence",{ascending:true}).limit(100);
 const categoryIds=[...new Set((transactions||[]).map(t=>t.category_id).filter(Boolean))];
 const {data:categories}=categoryIds.length ? await supabase.from("categories").select("id,name").in("id",categoryIds) : {data:[]};
 const categoryNames=new Map((categories||[]).map(c=>[c.id,c.name]));
 return <main className="shell dashboard"><AppNav/>
 <div className="topline"><div><div className="eyebrow">Statement</div><h1>{doc.original_filename}</h1><p className="muted">Uploaded {new Date(doc.created_at).toLocaleString()}</p></div><span className={"status "+(doc.status==="completed"?"ok":doc.status==="failed"?"warn":"")}>{doc.status.replace("_"," ")}</span></div>
 <section className="statement-overview"><div className="card"><div className="eyebrow">Transactions</div><div className="metric">{count??0}</div></div><div className="card"><div className="eyebrow">File size</div><div className="metric">{Math.max(1,Math.round(doc.byte_size/1024))} KB</div></div><ProcessingStatus stage={job?.stage||doc.status} status={job?.status||doc.status} progress={job?.progress??(doc.status==="completed"?100:0)}/></section>
 {(doc.error_message||job?.error_message)&&<div className="card" style={{marginTop:18}}><h2>Processing issue</h2><p>{doc.error_message||job?.error_message}</p><p className="muted">{doc.error_code||job?.error_code||"PROCESSING_ERROR"}</p></div>}
 <div className="card" style={{marginTop:18}}><div className="section-head"><h2>Transactions</h2><span className="muted">Showing up to 100 latest rows</span></div>
 {transactions?.length ? <div style={{overflowX:"auto"}}><table className="table identity-ledger"><thead><tr><th>Date</th><th>Counterparty / evidence</th><th>What happened</th><th>Amount</th><th>Category</th><th>Audit</th></tr></thead><tbody>{transactions.map(t=><tr key={t.id}><td><div className="statement-date"><strong>{t.transaction_date}</strong>{t.transaction_time&&<span>{t.transaction_time}</span>}{t.value_date&&t.value_date!==t.transaction_date&&<span>Value {t.value_date}</span>}</div></td><td><div className="merchant-cell"><span className="evidence-label">{identityRole(t.identity_type)}</span><strong>{t.merchant_name||t.merchant_raw||"—"}</strong>{t.merchant_raw&&<details className="bank-narration"><summary>View source evidence</summary><span>{t.merchant_raw}</span><div className="transaction-audit-meta">{t.bank_reference&&<p><b>Bank reference</b>{t.bank_reference}</p>}{t.running_balance!=null&&<p><b>Running balance</b>{t.currency} {Number(t.running_balance).toLocaleString("en-IN")}</p>}<p><b>Statement position</b>{t.statement_sequence?"Row "+t.statement_sequence:"Source row "+(t.source_row??"—")}{t.source_page?" · Page "+t.source_page:""}</p></div></details>}</div></td><td><div className="transaction-meaning"><strong>{t.transaction_label||directionLabel(t.direction)}</strong><span><i>{railLabel(t.payment_rail)}</i><i>{typeLabel(t.transaction_type)}</i></span></div></td><td><div className={'ledger-amount '+t.direction}><strong>{t.direction==="debit"?"−":"+"}{t.currency} {Number(t.amount).toLocaleString('en-IN')}</strong><span>{directionLabel(t.direction)}</span></div></td><td>{categoryNames.get(t.category_id)||"Uncategorized"}</td><td><div className="audit-state"><strong>{t.confidence==null?"Not scored":Math.round(Number(t.confidence)*100)+"% extraction"}</strong><span>{t.review_required?"Review required":"Ready"}</span></div></td></tr>)}</tbody></table></div> : <p className="muted">No transactions have been processed for this statement yet.</p>}</div>
 <div className="card" style={{marginTop:18}}><div className="section-head"><h2>Actions</h2><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn primary" href="/transactions">Open transaction ledger</Link><a className="btn" href="/api/export/ca">CA Ledger</a></div></div><p className="muted">Job attempts: {job?.attempts??0}{job?.completed_at ? " · Completed "+new Date(job.completed_at).toLocaleString() : ""}</p></div>
 </main>
}
