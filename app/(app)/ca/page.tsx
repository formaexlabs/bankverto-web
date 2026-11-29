import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import Link from "next/link";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {getPracticeStatus} from "@/lib/ca-practice-status";
import {formatDate} from "@/lib/display-date";
import {ArrowUpRight, FileText,CheckCircle2,Upload,Users,ClipboardList,Scale} from "lucide-react";
import styles from "./CAOverview.module.css";

const hrefFor=(href:string,workspaceId:string)=>href+"?workspaceId="+encodeURIComponent(workspaceId);

export default async function CAWorkspaceHome({searchParams}:{searchParams:Promise<{workspaceId?:string;clientId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)redirect("/login");
 const query=await searchParams;
 const requested=query.workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const {data:memberships,error}=await s.rpc("get_user_ca_workspaces");
 if(error)return <main className="page ca-page"><section className="card"><h1>CA workspace unavailable</h1><p className="muted">Workspace access could not be resolved. Refresh to try again.</p><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></section></main>;
 const membership=requested?(memberships||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(memberships||[]).find((w:{role:string})=>["owner","admin"].includes(w.role))||(memberships||[])[0];
 if(!membership)return <main className="page ca-page"><section className="card"><h1>No CA workspace yet</h1><p className="muted">Create a practice workspace before adding clients or documents.</p><Link className="btn primary" href="/workspaces/new">Create CA workspace</Link></section></main>;
 if(!["owner","admin"].includes(membership.role))redirect(hrefFor("/ca/portal",membership.workspace_id));
 const workspaceId=membership.workspace_id;
 const clientId=typeof query.clientId==='string'&&/^[0-9a-f-]{36}$/i.test(query.clientId)?query.clientId:undefined;
 const client=clientId?await s.from('ca_clients').select('id,name').eq('workspace_id',workspaceId).eq('id',clientId).maybeSingle():null;
 if(clientId&&(!client?.data||client.error))return <main className="page ca-page"><section className="card"><h1>Client unavailable</h1><p>Choose an active client in this practice.</p><Link href={hrefFor('/ca',workspaceId)}>All clients</Link></section></main>;
 const baseDocs=(head=false)=>{let q=s.from('documents').select(clientId?'id,original_filename,status,page_count,created_at,client_documents!inner(client_id)':'id,original_filename,status,page_count,created_at',{head,count:'exact'}).eq('workspace_id',workspaceId);if(clientId)q=q.eq('client_documents.client_id',clientId);return q;};
 let reviewQuery=s.from('transactions').select(clientId?'id,documents!inner(client_documents!inner(client_id))':'id',{head:true,count:'exact'}).eq('workspace_id',workspaceId).eq('review_required',true);
 if(clientId)reviewQuery=reviewQuery.eq('documents.client_documents.client_id',clientId);
 const [clients,documents,processing,attention,reviews,workflow]=await Promise.all([
  s.from("ca_clients").select("id",{head:true,count:"exact"}).eq("workspace_id",workspaceId).eq("status","active"),
  baseDocs().order("created_at",{ascending:false}).limit(6),
  baseDocs(true).in("status",["uploaded","queued","processing"]),
  baseDocs(true).in("status",["awaiting_input","failed","partial"]),
  reviewQuery,
  getPracticeStatus(s,workspaceId,clientId)
 ]);
 const recentDocuments=(documents.data||[]) as unknown as {id:string;original_filename:string|null;status:string;page_count:number|null;created_at:string}[];
 const summaryError=[clients,documents,processing,attention,reviews].some(result=>result.error)||workflow.unavailable;
 const scope=(path:string)=>path+"?"+new URLSearchParams({workspaceId,...(clientId?{clientId}:{})});
 const total=(key:"open_reconciliation"|"unmatched_invoices"|"tally_candidates")=>workflow.unavailable?"—":workflow.rows.reduce((sum,r)=>sum+r[key],0).toLocaleString("en-IN");
 const number=(result:{count:number|null;error:unknown})=>result.error?"—":(result.count??0).toLocaleString("en-IN");
 const statusLabel=(status:string)=>({completed:"Ready to review",awaiting_input:"Input needed",failed:"Processing failed",partial:"Partial results",uploaded:"Awaiting processing",queued:"Queued",processing:"Processing"}[status]||status.replaceAll("_"," "));
 return <main className={"page ca-page ca-home "+styles.overview}>
  <PageHeader iconKey="overview" className={styles.header}><div className="workbench-title"><span className="workbench-kicker">Chartered Accountant</span><h1>Practice overview</h1><p className="muted">Clients, source documents and review work in one organized practice desk.</p></div><div className={styles.headerActions}><Link className={styles.primaryAction} href={hrefFor('/ca/upload',workspaceId)}><Upload size={17} aria-hidden="true"/>Upload statement</Link><Link className="btn" href={hrefFor('/ca/clients',workspaceId)}>Clients</Link></div></PageHeader>
  {summaryError&&<p className="status warn" role="alert">Some practice counts could not load. Refresh to retry; unavailable counts appear as a dash.</p>}
  <section className={styles.summary} aria-labelledby="workload-heading"><div className={styles.panelHeading}><h2 id="workload-heading">Practice workload</h2><span>{client?.data?.name||"All clients in practice · shared statements may count for each client"}</span></div>
   <div className={styles.metricGroups}>
    <section className={styles.metricGroup} aria-labelledby="practice-volume-heading"><h3 id="practice-volume-heading">Practice volume</h3><dl className={styles.metrics}>
     <div><dt><Link href={hrefFor('/ca/clients',workspaceId)}>Clients <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{number(clients)}</dd></div>
     <div><dt><Link href={hrefFor('/ca/documents',workspaceId)}>Statements <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{number(documents)}</dd></div>
    </dl></section>
    <section className={styles.metricGroup} aria-labelledby="practice-work-heading"><h3 id="practice-work-heading">Work needing attention</h3><dl className={styles.metrics}>
     <div><dt><Link href={hrefFor('/ca/documents',workspaceId)}>In pipeline <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{number(processing)}</dd></div>
     <div><dt><Link href={scope('/ca/books')+'&tab=review'}>To review <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{number(reviews)}</dd></div>
     <div><dt><Link href={scope('/ca/books')+'&tab=reconciliation'}>Open reconciliation (client rows) <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{total('open_reconciliation')}</dd></div>
     <div><dt><Link href={scope('/ca/books')+'&tab=invoices'}>Unmatched invoices <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{total('unmatched_invoices')}</dd></div>
     <div><dt><Link href={scope('/ca/tally')+'&tab=export'}>Tally client-statement candidates <ArrowUpRight size={14} aria-hidden="true"/></Link></dt><dd>{total('tally_candidates')}</dd></div>
    </dl></section>
   </div>
  </section>
  <div className={styles.workArea}>
  <aside className={styles.taskRail} aria-label="Practice tasks">
  {!attention.error&&!reviews.error&&!attention.count&&!reviews.count?<section className={styles.taskPanel}><div className={styles.panelHeading}><h2>Review queue</h2><CheckCircle2 size={18} aria-hidden="true"/></div><p className={styles.note}>No statements or transactions waiting for a check.</p></section>:<section className={styles.taskPanel} aria-labelledby="attention-heading"><div className={styles.panelHeading}><h2 id="attention-heading">Needs your attention</h2><ClipboardList size={18} aria-hidden="true"/></div>
   {!attention.error&&(attention.count??0)>0&&<div className="practice-attention-row"><div><h3>{number(attention)} statement{attention.count===1?"":"s"} {attention.count===1?"needs":"need"} a check</h3><p>Use a file, retry processing or check partial results.</p></div><Link href={hrefFor("/ca/documents",workspaceId)}>Check statements <ArrowUpRight size={16} aria-hidden="true"/></Link></div>}
   {!reviews.error&&(reviews.count??0)>0&&<div className="practice-attention-row"><div><h3>{number(reviews)} transaction{reviews.count===1?"":"s"} waiting for review</h3><p>Compare flagged rows with the original statement before confirming them.</p></div><Link href={scope("/ca/books")+"&tab=review"}>Review transactions <ArrowUpRight size={16} aria-hidden="true"/></Link></div>}
   {(attention.error||reviews.error)&&<p className="muted">Attention counts are unavailable. Refresh this overview to try again.</p>}
  </section>}
  <section className={styles.taskPanel}><div className={styles.panelHeading}><h2>Practice desk</h2></div><Link className={styles.taskLink} href={hrefFor("/ca/clients",workspaceId)}><Users size={18} aria-hidden="true"/><span><strong>Client directory</strong><small>Manage client records</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link><Link className={styles.taskLink} href={scope("/ca/books")+"&tab=reconciliation"}><Scale size={18} aria-hidden="true"/><span><strong>Reconciliation</strong><small>Match and review entries</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link><Link className={styles.taskLink} href={scope("/ca/reports")}><ClipboardList size={18} aria-hidden="true"/><span><strong>Practice reports</strong><small>View practice activity</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link></section>
  </aside>
  <div className={styles.records}><section className="practice-recent" aria-labelledby="recent-heading"><div className="section-head"><div><h2 id="recent-heading">Latest statements</h2></div>{(documents.count??0)>6&&<Link className="practice-all-statements" href={hrefFor("/ca/documents",workspaceId)}>View all {number(documents)} <ArrowUpRight size={16} aria-hidden="true"/></Link>}</div>
   {documents.error?<p role="alert">Statements could not load. Refresh to retry.</p>:recentDocuments.length?<TableFrame label="Workspace records" className="table-wrap"><table className="mobile-card-table practice-recent-table"><thead><tr><th scope="col">Statement</th><th scope="col">Status</th><th scope="col" className="numeric">Pages</th></tr></thead><tbody>{recentDocuments.map(doc=><tr key={doc.id}><td data-label="Statement"><div className="practice-file"><FileText size={20} aria-hidden="true"/><div><Link href={hrefFor("/ca/documents/"+doc.id,workspaceId)}>{doc.original_filename||"Unnamed statement"}</Link><p className="practice-upload-date">Uploaded {formatDate(doc.created_at)}</p></div></div></td><td data-label="Status"><span className="practice-document-status" data-state={doc.status}>{statusLabel(doc.status)}</span></td><td data-label="Pages">{doc.page_count??"—"}</td></tr>)}</tbody></table></TableFrame>:<div className="practice-empty"><FileText size={28} aria-hidden="true"/><h3>{!clients.error&&!clients.count?"Start with your first client":"No statements yet"}</h3><p className="muted">{!clients.error&&!clients.count?"Add a client so every statement has the right owner.":"Upload a statement to begin reviewing client records."}</p>{!clients.error&&!clients.count&&<Link className="btn primary" href={hrefFor("/ca/clients",workspaceId)}>Add a client <ArrowUpRight size={16} aria-hidden="true"/></Link>}</div>}
  </section></div>
  </div>
 </main>;
}
