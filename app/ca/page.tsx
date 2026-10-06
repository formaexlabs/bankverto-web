import Link from "next/link";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import AppNav from "../components/AppNav";
import RefreshPage from "../components/RefreshPage";
import {createClient} from "@/lib/supabase/server";
import {formatDate} from "@/lib/display-date";

const hrefFor=(href:string,workspaceId:string)=>href+"?workspaceId="+encodeURIComponent(workspaceId);

export default async function CAWorkspaceHome({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)redirect("/login");
 const requested=(await searchParams).workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const {data:memberships,error}=await s.rpc("get_user_ca_workspaces");
 if(error)return <main className="page ca-page"><AppNav/><section className="card"><h1>CA workspace unavailable</h1><p className="muted">Workspace access could not be resolved. Refresh to try again.</p><Link className="btn" href="/workspaces">All workspaces</Link></section></main>;
 const membership=requested?(memberships||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(memberships||[]).find((w:{role:string})=>["owner","admin"].includes(w.role))||(memberships||[])[0];
 if(!membership)return <main className="page ca-page"><AppNav/><section className="card"><h1>No CA workspace yet</h1><p className="muted">Create a practice workspace before adding clients or documents.</p><Link className="btn primary" href="/workspaces/new">Create CA workspace</Link></section></main>;
 if(!["owner","admin"].includes(membership.role))redirect(hrefFor("/ca/portal",membership.workspace_id));
 const workspaceId=membership.workspace_id;
 const [clients,documents,processing,attention,reviews]=await Promise.all([
  s.from("ca_clients").select("id",{head:true,count:"exact"}).eq("workspace_id",workspaceId).eq("status","active"),
  s.from("documents").select("id,original_filename,status,page_count,created_at",{count:"exact"}).eq("workspace_id",workspaceId).order("created_at",{ascending:false}).limit(6),
  s.from("documents").select("id",{head:true,count:"exact"}).eq("workspace_id",workspaceId).in("status",["uploaded","queued","processing"]),
  s.from("documents").select("id",{head:true,count:"exact"}).eq("workspace_id",workspaceId).in("status",["awaiting_input","failed","partial"]),
  s.from("transactions").select("id",{head:true,count:"exact"}).eq("workspace_id",workspaceId).eq("review_required",true)
 ]);
 const summaryError=[clients,documents,processing,attention,reviews].some(result=>result.error);
 const number=(result:{count:number|null;error:unknown})=>result.error?"—":(result.count??0).toLocaleString("en-IN");
 const statusLabel=(status:string)=>({completed:"Ready to review",awaiting_input:"Input needed",failed:"Processing failed",partial:"Partial results",uploaded:"Awaiting processing",queued:"Queued",processing:"Processing"}[status]||status.replaceAll("_"," "));
 return <main className="page ca-page ca-home"><AppNav caWorkspaceId={workspaceId}/>
  <header className="ca-overview-header"><div><h1>Practice overview</h1><p className="muted">{membership.workspace_name||"Your practice"} · Work in progress and records that need attention.</p></div><RefreshPage/></header>
  {summaryError&&<p className="status warn" role="alert">Some practice counts could not load. Refresh to retry; unavailable counts appear as a dash.</p>}
  <section className="practice-workload" aria-labelledby="workload-heading"><h2 id="workload-heading">Current workload</h2><dl className="practice-totals"><div><dt>Active clients</dt><dd>{number(clients)}</dd></div><div><dt>Statements</dt><dd>{number(documents)}</dd></div><div><dt>In progress</dt><dd>{number(processing)}</dd></div><div><dt>Rows to review</dt><dd>{number(reviews)}</dd></div></dl><p className="muted practice-count-note">Counts cover this CA workspace. Refresh to update them.</p></section>
  <section className="practice-attention" aria-labelledby="attention-heading"><h2 id="attention-heading">Needs your attention</h2>
   {!attention.error&&(attention.count??0)>0&&<div className="practice-attention-row"><div><h3>{number(attention)} statement{attention.count===1?"":"s"} {attention.count===1?"needs":"need"} a check</h3><p>Open password requests, failed statements or partial results to check the next step.</p></div><Link href={hrefFor("/ca/documents",workspaceId)}>Check statements</Link></div>}
   {!reviews.error&&(reviews.count??0)>0&&<div className="practice-attention-row"><div><h3>{number(reviews)} transaction{reviews.count===1?"":"s"} waiting for review</h3><p>Check the extracted row against its source before confirming it.</p></div><Link href={hrefFor("/ca/review",workspaceId)}>Review transactions</Link></div>}
   {!attention.error&&!reviews.error&&!attention.count&&!reviews.count&&<p className="muted">No processing issues or flagged transactions to review.</p>}
   {(attention.error||reviews.error)&&<p className="muted">Attention counts are unavailable. Refresh this overview to try again.</p>}
  </section>
  <section className="practice-recent" aria-labelledby="recent-heading"><div className="section-head"><div><h2 id="recent-heading">Latest statements</h2><p className="muted">The six most recently uploaded statements in this practice.</p></div>{(documents.count??0)>6&&<Link href={hrefFor("/ca/documents",workspaceId)}>View all {number(documents)}</Link>}</div>
   {documents.error?<p role="alert">Statements could not load. Refresh to retry.</p>:documents.data?.length?<div className="table-wrap"><table className="mobile-card-table practice-recent-table"><thead><tr><th scope="col">Statement</th><th scope="col">Status</th><th scope="col">Pages</th><th scope="col">Uploaded</th></tr></thead><tbody>{documents.data.map(doc=><tr key={doc.id}><td data-label="Statement"><Link href={hrefFor("/ca/documents/"+doc.id,workspaceId)}>{doc.original_filename||"Unnamed statement"}</Link></td><td data-label="Status">{statusLabel(doc.status)}</td><td data-label="Pages">{doc.page_count??"—"}</td><td data-label="Uploaded">{formatDate(doc.created_at)}</td></tr>)}</tbody></table></div>:<p className="muted">No statements uploaded yet. Use Upload statement in the workspace navigation to add one.</p>}
  </section>
 </main>;
}
