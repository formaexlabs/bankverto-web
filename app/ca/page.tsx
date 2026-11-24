import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import Link from "next/link";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {formatDate} from "@/lib/display-date";
import {ArrowUpRight, FileText,CheckCircle2,Upload} from "lucide-react";

const hrefFor=(href:string,workspaceId:string)=>href+"?workspaceId="+encodeURIComponent(workspaceId);

export default async function CAWorkspaceHome({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)redirect("/login");
 const requested=(await searchParams).workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const {data:memberships,error}=await s.rpc("get_user_ca_workspaces");
 if(error)return <main className="page ca-page"><section className="card"><h1>CA workspace unavailable</h1><p className="muted">Workspace access could not be resolved. Refresh to try again.</p><Link className="btn" href="/workspaces">All workspaces</Link></section></main>;
 const membership=requested?(memberships||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(memberships||[]).find((w:{role:string})=>["owner","admin"].includes(w.role))||(memberships||[])[0];
 if(!membership)return <main className="page ca-page"><section className="card"><h1>No CA workspace yet</h1><p className="muted">Create a practice workspace before adding clients or documents.</p><Link className="btn primary" href="/workspaces/new">Create CA workspace</Link></section></main>;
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
 return <main className="page ca-page ca-home">
  <PageHeader iconKey="overview"><div className="workbench-title"><span className="workbench-kicker">CHARTERED ACCOUNTANT / PRACTICE</span><h1>Practice overview</h1><p className="muted">Clients, source documents and review work in one organized practice desk.</p></div><div className="section-actions"><Link className="btn primary" href={hrefFor('/ca/upload',workspaceId)}><Upload size={17} aria-hidden="true"/>Upload statement</Link><Link className="btn" href={hrefFor('/ca/clients',workspaceId)}>Clients</Link></div></PageHeader>
  {summaryError&&<p className="status warn" role="alert">Some practice counts could not load. Refresh to retry; unavailable counts appear as a dash.</p>}
  <section className="practice-workload" aria-labelledby="workload-heading"><div className="practice-workload-heading"><h2 id="workload-heading">Your practice at a glance</h2></div><dl className="practice-totals">
   <div><dt><Link href={hrefFor('/ca/clients',workspaceId)}>Clients <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{number(clients)}</dd></div>
   <div><dt><Link href={hrefFor('/ca/documents',workspaceId)}>Statements <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{number(documents)}</dd></div>
   <div><dt><Link href={hrefFor('/ca/documents',workspaceId)}>In pipeline <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{number(processing)}</dd></div>
   <div><dt><Link href={hrefFor('/ca/review',workspaceId)}>To review <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{number(reviews)}</dd></div>
  </dl></section>
  <div className="practice-overview-content">
  {!attention.error&&!reviews.error&&!attention.count&&!reviews.count?<p className="practice-clear"><CheckCircle2 size={21} aria-hidden="true"/>No statements or transactions waiting for a check.</p>:<section className="practice-attention" aria-labelledby="attention-heading"><h2 id="attention-heading">Needs your attention</h2>
   {!attention.error&&(attention.count??0)>0&&<div className="practice-attention-row"><div><h3>{number(attention)} statement{attention.count===1?"":"s"} {attention.count===1?"needs":"need"} a check</h3><p>Use a file, retry processing or check partial results.</p></div><Link href={hrefFor("/ca/documents",workspaceId)}>Check statements <ArrowUpRight size={16} aria-hidden="true"/></Link></div>}
   {!reviews.error&&(reviews.count??0)>0&&<div className="practice-attention-row"><div><h3>{number(reviews)} transaction{reviews.count===1?"":"s"} waiting for review</h3><p>Compare flagged rows with the original statement before confirming them.</p></div><Link href={hrefFor("/ca/review",workspaceId)}>Review transactions <ArrowUpRight size={16} aria-hidden="true"/></Link></div>}
   {(attention.error||reviews.error)&&<p className="muted">Attention counts are unavailable. Refresh this overview to try again.</p>}
  </section>}
  <section className="practice-recent" aria-labelledby="recent-heading"><div className="section-head"><div><h2 id="recent-heading">Latest statements</h2></div>{(documents.count??0)>6&&<Link className="practice-all-statements" href={hrefFor("/ca/documents",workspaceId)}>View all {number(documents)} <ArrowUpRight size={16} aria-hidden="true"/></Link>}</div>
   {documents.error?<p role="alert">Statements could not load. Refresh to retry.</p>:documents.data?.length?<TableFrame label="Workspace records" className="table-wrap"><table className="mobile-card-table practice-recent-table"><thead><tr><th scope="col">Statement</th><th scope="col">Status</th><th scope="col" className="numeric">Pages</th></tr></thead><tbody>{documents.data.map(doc=><tr key={doc.id}><td data-label="Statement"><div className="practice-file"><FileText size={20} aria-hidden="true"/><div><Link href={hrefFor("/ca/documents/"+doc.id,workspaceId)}>{doc.original_filename||"Unnamed statement"}</Link><p className="practice-upload-date">Uploaded {formatDate(doc.created_at)}</p></div></div></td><td data-label="Status"><span className="practice-document-status" data-state={doc.status}>{statusLabel(doc.status)}</span></td><td data-label="Pages">{doc.page_count??"—"}</td></tr>)}</tbody></table></TableFrame>:<div className="practice-empty"><FileText size={28} aria-hidden="true"/><h3>{!clients.error&&!clients.count?"Start with your first client":"No statements yet"}</h3><p className="muted">{!clients.error&&!clients.count?"Add a client so every statement has the right owner.":"Upload a statement to begin reviewing client records."}</p>{!clients.error&&!clients.count&&<Link className="btn primary" href={hrefFor("/ca/clients",workspaceId)}>Add a client <ArrowUpRight size={16} aria-hidden="true"/></Link>}</div>}
  </section>
  </div>
 </main>;
}
