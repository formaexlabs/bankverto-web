import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import FeatureAccess from "../../components/FeatureAccess";
import {formatDate} from "@/lib/display-date";
import Link from "next/link";
import {cookies} from "next/headers";
import ExportControls from "../../components/ExportControls";
import {createClient} from "@/lib/supabase/server";

export default async function CAReports({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const requested=(await searchParams).workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const {data:workspaces,error:workspaceError}=await s.rpc("get_user_ca_workspaces");
 if(workspaceError)return <main className="page ca-page"><div role="alert" className="status warn">CA workspaces could not load.</div></main>;
 const membership=requested?(workspaces||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(workspaces||[]).find((w:{role:string})=>["owner","admin"].includes(w.role));
 if(!membership||!["owner","admin"].includes(membership.role))return <main className="page ca-page"><section className="card"><h1>Manager access required</h1><p className="muted">Practice-wide reports are limited to CA workspace owners and administrators.</p><Link className="btn" href="/workspaces">Choose workspace</Link></section></main>;
 const workspaceId=membership.workspace_id;
 const {data:allowed}=await s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:"advanced_reports"});
 if(allowed!==true)return <main className="page ca-page"><PageHeader iconKey="reports"><div><h1>Practice reports</h1><p className="muted">Statement activity and review work across your practice.</p></div></PageHeader><FeatureAccess feature="Practice reports" plan="CA Practice" description="Review statement volumes, reconciliation work and transactions that still need checking."/></main>;

 const results=await Promise.all([
  s.from("ca_clients").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("status","active"),
  s.from("documents").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId),
  s.from("transactions").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId),
  s.from("transactions").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("review_required",true),
  s.from("ca_reconciliation_items").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("status","open"),
  s.from("documents").select("id,original_filename,status,page_count,created_at,client_documents(client_id,ca_clients(name))").eq("workspace_id",workspaceId).order("created_at",{ascending:false}).limit(20)
 ]);
 const [{count:clients},{count:documents},{count:transactions},{count:review},{count:openReconciliation},{data:recentDocs,error:recentError}]=results;
 const count=(index:number,value:number|null)=>results[index].error?'—':value??0;
 const summaryError=results.some(result=>result.error);
 const completed=(recentDocs||[]).filter(d=>d.status==="completed").length;
 const attention=(recentDocs||[]).filter(d=>["failed","awaiting_input","partial"].includes(d.status)).length;
 return <main className="page ca-page ca-reports-page">
  <PageHeader iconKey="reports"><div><h1>Practice reports</h1><p className="muted">Review activity for this practice and the clients you can access.</p></div><div className="section-actions"><ExportControls workspaceId={workspaceId}/><Link className="btn" href={`/ca/review?workspaceId=${encodeURIComponent(workspaceId)}`}>Review queue</Link></div></PageHeader>
  {summaryError&&<p className="status warn" role="alert">Some report data could not load. Refresh to retry; unavailable counts are not shown as zero.</p>}
  <section className="summary-strip" aria-label="Practice report totals">
   <div className="card"><div className="eyebrow">Active clients</div><div className="metric">{count(0,clients)}</div><p className="muted">Current client records.</p></div>
   <div className="card"><div className="eyebrow">Statements</div><div className="metric">{count(1,documents)}</div><p className="muted">All statement records.</p></div>
   <div className="card"><div className="eyebrow">Transactions</div><div className="metric">{count(2,transactions)}</div><p className="muted">Extracted statement rows.</p></div>
   <div className="card"><div className="eyebrow">Rows to review</div><div className="metric">{count(3,review)}</div><p className="muted">Transactions awaiting a check.</p></div>
  </section>
  <p className="report-context">Open reconciliation: <strong>{count(4,openReconciliation)}</strong>. {recentError?'Recent document quality is unavailable.':`${completed} completed and ${attention} needing attention across the ${recentDocs?.length??0} most recent statements.`}</p>
  <section className="card section-space"><div className="section-head"><div><h2>Recent statement activity</h2><p className="muted">Check each statement’s status and client before reviewing.</p></div></div>{recentError?<p role="alert">Statement activity could not load. Refresh to retry.</p>:!recentDocs?.length?<div className="empty-state"><h3>No statements yet</h3><p>Upload a client statement to start this report.</p><Link className="btn" href={`/ca/upload?workspaceId=${encodeURIComponent(workspaceId)}`}>Upload statement</Link></div>:<TableFrame label="Reports" className="table-wrap"><table className="mobile-card-table ca-reports-table"><thead><tr><th scope="col">Statement</th><th scope="col">Client</th><th scope="col">Status</th><th scope="col" className="numeric">Pages</th><th scope="col">Added</th></tr></thead><tbody>{recentDocs.map((doc:any)=><tr key={doc.id}><td data-label="Statement"><Link href={`/ca/documents/${doc.id}?workspaceId=${workspaceId}`}>{doc.original_filename}</Link></td><td data-label="Client">{doc.client_documents?.map((x:any)=>x.ca_clients?.name).filter(Boolean).join(", ")||"Unassigned"}</td><td data-label="Status">{doc.status.replaceAll("_"," ")}</td><td data-label="Pages">{doc.page_count??"—"}</td><td data-label="Added">{formatDate(doc.created_at)}</td></tr>)}</tbody></table></TableFrame>}</section>
 </main>;
}

