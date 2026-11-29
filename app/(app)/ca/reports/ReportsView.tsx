import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import FeatureAccess from "../../../components/FeatureAccess";
import {formatDate} from "@/lib/display-date";
import Link from "next/link";
import {cookies} from "next/headers";
import ExportControls from "../../../components/ExportControls";
import {createClient} from "@/lib/supabase/server";
import {getPracticeStatus} from "@/lib/ca-practice-status";
import StatementCompleteness from "@/app/components/StatementCompleteness";

export default async function CAReports({searchParams}:{searchParams:Promise<{workspaceId?:string;clientId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const query=await searchParams;
 const requested=query.workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const {data:workspaces,error:workspaceError}=await s.rpc("get_user_ca_workspaces");
 if(workspaceError)return <main className="page ca-page"><div role="alert" className="status warn">CA workspaces could not load.</div></main>;
 const membership=requested?(workspaces||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(workspaces||[]).find((w:{role:string})=>["owner","admin"].includes(w.role));
 if(!membership||!["owner","admin"].includes(membership.role))return <main className="page ca-page"><section className="card"><h1>Manager access required</h1><p className="muted">Practice-wide reports are limited to CA workspace owners and administrators.</p><Link className="btn" href="/workspaces?choose=1">Choose workspace</Link></section></main>;
 const workspaceId=membership.workspace_id;
 const {data:allowed}=await s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:"advanced_reports"});
 if(allowed!==true)return <main className="page ca-page"><PageHeader iconKey="reports"><div><h1>Practice reports</h1><p className="muted">Statement activity and review work across your practice.</p></div></PageHeader><FeatureAccess feature="Practice reports" plan="CA Practice" description="Review statement volumes, reconciliation work and transactions that still need checking."/></main>;

 const clientId=query.clientId&&/^[0-9a-f-]{36}$/i.test(query.clientId)?query.clientId:undefined;
 const report=await getPracticeStatus(s,workspaceId,clientId);
 const selected=report.rows.find(r=>r.client_id===clientId);
 const scope=(path:string,id?:string)=>path+"?"+new URLSearchParams({workspaceId,...(id?{clientId:id}:{})});
 if(clientId&&!report.unavailable&&!selected)return <main className="page ca-page"><h1>Client unavailable</h1><Link className="btn" href={scope('/ca/reports')}>All clients</Link></main>;
 let clientQuery=s.from("ca_clients").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("status","active");
 let documentQuery=s.from("documents").select(clientId?"id,client_documents!inner(client_id)":"id",{count:"exact",head:true}).eq("workspace_id",workspaceId);
 const transactionsSelect=clientId?"id,documents!inner(client_documents!inner(client_id))":"id";
 let transactionQuery=s.from("transactions").select(transactionsSelect,{count:"exact",head:true}).eq("workspace_id",workspaceId);
 let reviewQuery=s.from("transactions").select(transactionsSelect,{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("review_required",true);
 let reconciliationQuery=s.from("ca_reconciliation_items").select(clientId?"id,transactions!inner(documents!inner(client_documents!inner(client_id)))":"id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("status","open");
 let recentQuery=s.from("documents").select("id,original_filename,status,page_count,created_at,client_documents"+(clientId?"!inner":"")+"(client_id,ca_clients(name))").eq("workspace_id",workspaceId).order("created_at",{ascending:false}).limit(20);
 if(clientId){
  clientQuery=clientQuery.eq("id",clientId);
  documentQuery=documentQuery.eq("client_documents.client_id",clientId);
  transactionQuery=transactionQuery.eq("documents.client_documents.client_id",clientId);
  reviewQuery=reviewQuery.eq("documents.client_documents.client_id",clientId);
  reconciliationQuery=reconciliationQuery.eq("transactions.documents.client_documents.client_id",clientId);
  recentQuery=recentQuery.eq("client_documents.client_id",clientId);
 }
 const results=await Promise.all([clientQuery,documentQuery,transactionQuery,reviewQuery,reconciliationQuery,recentQuery]);
 const [{count:clients},{count:documents},{count:transactions},{count:review},{count:openReconciliation},{data:recentData,error:recentError}]=results;
 const recentDocs=recentData as unknown as {id:string;status:string;original_filename:string;page_count:number|null;created_at:string;client_documents?:{client_id:string;ca_clients:{name:string}|null}[]}[]|null;
 const count=(index:number,value:number|null)=>results[index].error||value===null||!Number.isSafeInteger(value)||value<0?'—':value.toLocaleString('en-IN');
 const summaryError=results.some(result=>result.error)||[clients,documents,transactions,review,openReconciliation].some(value=>value===null||!Number.isSafeInteger(value)||value<0);
 const completed=(recentDocs||[]).filter(d=>d.status==="completed").length;
 const attention=(recentDocs||[]).filter(d=>["failed","awaiting_input","partial"].includes(d.status)).length;
 return <main className="page ca-page ca-reports-page">
  <PageHeader iconKey="reports"><div><h1>Practice reports</h1><p className="muted">Review activity for this practice and the clients you can access.</p></div><div className="section-actions"><div className="report-transaction-export"><span className="eyebrow">General transaction export · selected scope</span><ExportControls workspaceId={workspaceId} clientId={clientId}/></div><Link className="btn" href={scope("/ca/books",clientId)+"&tab=review"}>Review queue</Link></div></PageHeader>
  {summaryError&&<p className="status warn" role="alert">Some report data could not load. Refresh to retry; unavailable counts are not shown as zero.</p>}
  <div className="report-scope-line"><span>Reporting scope</span><strong>{membership.workspace_name||'Selected CA practice'}</strong><span>{selected?.name||(clientId?"Selected client":"All workspace records")}</span></div>
  <section className="summary-strip" aria-label="Selected-scope report totals">
   <div className="card"><div className="eyebrow">Active clients</div><div className="metric">{count(0,clients)}</div><p className="muted">Current client records.</p><Link className="report-metric-link" href={`/ca/clients?workspaceId=${encodeURIComponent(workspaceId)}`}>Open clients</Link></div>
   <div className="card"><div className="eyebrow">Statements</div><div className="metric">{count(1,documents)}</div><p className="muted">Statement records in this scope.</p><Link className="report-metric-link" href={scope("/ca/documents",clientId)}>Open statements</Link></div>
   <div className="card"><div className="eyebrow">Transactions</div><div className="metric">{count(2,transactions)}</div><p className="muted">Extracted statement rows.</p></div>
   <div className="card"><div className="eyebrow">Rows to review</div><div className="metric">{count(3,review)}</div><p className="muted">Transactions awaiting a check.</p><Link className="report-metric-link" href={scope("/ca/books",clientId)+"&tab=review"}>Open review queue</Link></div>
  </section>
  <div className="report-followup"><div><span>Open reconciliation</span><strong>{count(4,openReconciliation)}</strong><Link className="report-metric-link" href={scope("/ca/books",clientId)+"&tab=reconciliation"}>Review exceptions</Link></div><div><span>Recent statement activity</span><p className="report-context">{recentError?'Recent document quality is unavailable.':`${completed} completed and ${attention} needing attention across the ${recentDocs?.length??0} most recent statements.`}</p></div></div>
  <section className="card section-space"><div className="section-head"><div><h2>Client status matrix</h2><p className="muted">Live all-period counts for active clients. Suspense exposure includes unmapped allocations and is shown separately by currency. Tally candidates still require the final export preview and a Tally test-company import.</p></div></div>
  {report.unavailable?<p role="alert" className="status warn">The client workflow summary could not load. Refresh to retry.</p>:!report.rows.length?<p>No active clients in this scope.</p>:<TableFrame label="Client workflow status" className="table-wrap"><table className="mobile-card-table"><thead><tr><th>Client</th><th>Statements</th><th>Review rows</th><th>Open reconciliation</th><th>Matched</th><th>Unmatched invoices</th><th>Ledger checks</th><th>Suspense amount</th><th>Tally candidates</th><th>FY coverage</th></tr></thead><tbody>{report.rows.map(r=><tr key={r.client_id}><td data-label="Client">{r.name}</td><td data-label="Statements"><Link href={scope('/ca/documents',r.client_id)}>{r.statements}</Link></td><td data-label="Review rows"><Link href={scope('/ca/books',r.client_id)+'&tab=review'}>{r.review_rows}</Link></td><td data-label="Open reconciliation"><Link href={scope('/ca/books',r.client_id)+'&tab=reconciliation'}>{r.open_reconciliation}</Link></td><td data-label="Matched">{r.matched_reconciliation}</td><td data-label="Unmatched invoices"><Link href={scope('/ca/books',r.client_id)+'&tab=invoices'}>{r.unmatched_invoices}</Link></td><td data-label="Ledger checks"><Link href={scope('/ca/tally',r.client_id)}>{r.unmapped_rows}</Link></td><td data-label="Suspense amount">{r.suspense_amounts.length?r.suspense_amounts.map(x=><div key={x.currency}>{x.currency} {x.amount}</div>):'—'}</td><td data-label="Tally candidates"><Link href={scope('/ca/tally',r.client_id)+'&tab=export'}>{r.tally_candidates} · Export</Link></td><td data-label="FY coverage"><Link href={scope('/ca/reports',r.client_id)}>Check coverage</Link></td></tr>)}</tbody></table></TableFrame>}
  {selected&&<StatementCompleteness workspaceId={workspaceId} clientId={selected.client_id}/>}</section>
  <section className="card section-space"><div className="section-head"><div><h2>Recent statement activity</h2><p className="muted">Check each statement’s status and client before reviewing.</p></div></div>{recentError?<p role="alert">Statement activity could not load. Refresh to retry.</p>:!recentDocs?.length?<div className="empty-state"><h3>No statements yet</h3><p>Upload a client statement to start this report.</p><Link className="btn" href={scope("/ca/upload",clientId)}>Upload statement</Link></div>:<TableFrame label="Reports" className="table-wrap"><table className="mobile-card-table ca-reports-table"><thead><tr><th scope="col">Statement</th><th scope="col">Client</th><th scope="col">Status</th><th scope="col" className="numeric">Pages</th><th scope="col">Added</th></tr></thead><tbody>{recentDocs.map((doc:any)=><tr key={doc.id}><td data-label="Statement"><Link href={scope("/ca/documents/"+doc.id,clientId)}>{doc.original_filename}</Link></td><td data-label="Client">{doc.client_documents?.map((x:any)=>x.ca_clients?.name).filter(Boolean).join(", ")||"Unassigned"}</td><td data-label="Status">{doc.status.replaceAll("_"," ")}</td><td data-label="Pages">{doc.page_count??"—"}</td><td data-label="Added">{formatDate(doc.created_at)}</td></tr>)}</tbody></table></TableFrame>}</section>
 </main>;
}
