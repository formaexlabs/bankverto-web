import {formatDate} from "@/lib/display-date";
import Link from "next/link";
import {cookies} from "next/headers";
import AppNav from "../../components/AppNav";
import ExportControls from "../../components/ExportControls";
import {createClient} from "@/lib/supabase/server";

export default async function CAReports({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const requested=(await searchParams).workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const {data:workspaces,error:workspaceError}=await s.rpc("get_user_ca_workspaces");
 if(workspaceError)return <main className="page"><AppNav/><div role="alert" className="status warn">CA workspaces could not load.</div></main>;
 const membership=(workspaces||[]).find((w:{workspace_id:string})=>w.workspace_id===requested)||(workspaces||[]).find((w:{role:string})=>["owner","admin"].includes(w.role));
 if(!membership||!["owner","admin"].includes(membership.role))return <main className="page"><AppNav/><section className="card"><h1>Manager access required</h1><p className="muted">Practice-wide reports are limited to CA workspace owners and administrators.</p><Link className="btn" href="/ca/portal">Open client portal</Link></section></main>;
 const workspaceId=membership.workspace_id;
 const {data:allowed}=await s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:"advanced_reports"});
 if(allowed!==true)return <main className="page"><AppNav caWorkspaceId={workspaceId}/><div className="topline"><div><div className="eyebrow">CA Workspace / reports</div><h1>Practice reports</h1><p className="muted">Advanced practice reporting is available on eligible CA plans.</p></div></div><section className="card"><h2>Reporting is not included in this workspace plan</h2><p className="muted">Document review and exports remain available according to the active workspace entitlements.</p><Link className="btn primary" href={`/pricing?family=ca&workspaceId=${encodeURIComponent(workspaceId)}`}>Compare CA plans</Link></section></main>;

 const [{count:clients},{count:documents},{count:transactions},{count:review},{count:openReconciliation},{data:recentDocs}]=await Promise.all([
  s.from("ca_clients").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("status","active"),
  s.from("documents").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId),
  s.from("transactions").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId),
  s.from("transactions").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("review_required",true),
  s.from("ca_reconciliation_items").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("status","open"),
  s.from("documents").select("id,original_filename,status,page_count,created_at,client_documents(client_id,ca_clients(name))").eq("workspace_id",workspaceId).order("created_at",{ascending:false}).limit(20)
 ]);
 const completed=(recentDocs||[]).filter(d=>d.status==="completed").length;
 const attention=(recentDocs||[]).filter(d=>["failed","awaiting_input"].includes(d.status)).length;
 return <main className="page"><AppNav caWorkspaceId={workspaceId}/>
  <div className="section-head"><div><div className="eyebrow">CA Workspace / reporting</div><h1>Practice reports</h1><p className="muted">Operational review metrics for this CA workspace. Counts respect workspace and client access boundaries.</p></div><div className="section-actions"><ExportControls workspaceId={workspaceId}/><Link className="btn" href={`/ca/review?workspaceId=${encodeURIComponent(workspaceId)}`}>Review queue</Link></div></div>
  <section className="grid grid3">
   <div className="card"><div className="eyebrow">Active clients</div><div className="metric">{clients??0}</div><p className="muted">Client records in this workspace.</p></div>
   <div className="card"><div className="eyebrow">Statements</div><div className="metric">{documents??0}</div><p className="muted">Source documents retained for auditability.</p></div>
   <div className="card"><div className="eyebrow">Transactions</div><div className="metric">{transactions??0}</div><p className="muted">Canonical transaction rows.</p></div>
   <div className="card"><div className="eyebrow">Needs transaction review</div><div className="metric">{review??0}</div><p className="muted">Rows still flagged for human attention.</p></div>
   <div className="card"><div className="eyebrow">Open reconciliation</div><div className="metric">{openReconciliation??0}</div><p className="muted">Reconciliation exceptions not yet resolved.</p></div>
   <div className="card"><div className="eyebrow">Recent document quality</div><strong>{completed} completed · {attention} attention</strong><p className="muted">Across the 20 most recent statements.</p></div>
  </section>
  <section className="card" style={{marginTop:18}}><div className="section-head"><div><h2>Recent statement activity</h2><p className="muted">Use source status and client ownership to focus review work.</p></div></div>{!recentDocs?.length?<p className="muted">No statements yet.</p>:<div className="table-wrap"><table className="mobile-card-table ca-reports-table"><thead><tr><th>Statement</th><th>Client</th><th>Status</th><th>Pages</th><th>Added</th></tr></thead><tbody>{recentDocs.map((doc:any)=><tr key={doc.id}><td data-label="Statement"><Link href={`/statements/${doc.id}`}>{doc.original_filename}</Link></td><td data-label="Client">{doc.client_documents?.map((x:any)=>x.ca_clients?.name).filter(Boolean).join(", ")||"Unassigned"}</td><td data-label="Status">{doc.status.replaceAll("_"," ")}</td><td data-label="Pages">{doc.page_count??"—"}</td><td data-label="Added">{formatDate(doc.created_at)}</td></tr>)}</tbody></table></div>}</section>
 </main>;
}

