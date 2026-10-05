import Link from "next/link";
import {ArrowUpRight} from "lucide-react";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import AppNav from "../components/AppNav";
import {createClient} from "@/lib/supabase/server";

const intake=[
  {title:"Clients",description:"Add clients and manage their records.",href:"/ca/clients",meta:"Directory"},
  {title:"Documents",description:"Find statements and check their progress.",href:"/ca/documents",meta:"Intake"},
  {title:"Requests",description:"Ask clients for missing statements.",href:"/ca/requests",meta:"Collection"},
];
const review=[
  {title:"Review queue",description:"Check uncertain rows and possible duplicates.",href:"/ca/review",meta:"Attention"},
  {title:"Rules",description:"Save corrections for future statements.",href:"/ca/rules",meta:"Automation"},
  {title:"Reconciliation",description:"Compare entries and resolve differences.",href:"/ca/reconciliation",meta:"Control"},
  {title:"Ledger mapping",description:"Map categories to ledger and tax codes.",href:"/ca/ledger",meta:"Output"},
];

const hrefFor=(href:string,workspaceId:string)=>`${href}?workspaceId=${encodeURIComponent(workspaceId)}`;

function WorkspaceRow({item,workspaceId}:{item:(typeof intake)[number];workspaceId:string}){
  return <Link className="workspace-row" href={hrefFor(item.href,workspaceId)}><div><strong>{item.title}</strong><p>{item.description}</p></div><ArrowUpRight size={18} aria-hidden="true"/></Link>;
}

export default async function CAWorkspaceHome({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)redirect("/login");
 const requested=(await searchParams).workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const {data:memberships,error}=await s.rpc("get_user_ca_workspaces");
 if(error)return <main className="page ca-page"><AppNav/><section className="card"><h1>CA workspace unavailable</h1><p className="muted">Workspace access could not be resolved. Refresh to try again.</p><Link className="btn" href="/workspaces">All workspaces</Link></section></main>;
 const membership=requested?(memberships||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(memberships||[]).find((w:{role:string})=>["owner","admin"].includes(w.role))||(memberships||[])[0];
 if(!membership)return <main className="page ca-page"><AppNav/><section className="card"><h1>No CA workspace yet</h1><p className="muted">Create a practice workspace before adding clients or documents.</p><Link className="btn primary" href="/workspaces/new">Create CA workspace</Link></section></main>;
 if(!["owner","admin"].includes(membership.role))redirect(hrefFor("/ca/portal",membership.workspace_id));
 const workspaceId=membership.workspace_id;
 return <main className="page ca-page ca-home"><AppNav caWorkspaceId={workspaceId}/>
  <header className="ca-overview-header"><div><h1>Practice overview</h1><p className="muted">Collect client statements, review transactions and prepare your exports.</p></div><div className="section-actions"><Link className="btn" href={hrefFor("/ca/clients",workspaceId)}>Clients</Link><Link className="btn primary" href={hrefFor("/ca/upload",workspaceId)}>Upload statement</Link></div></header>
  <div className="ca-workflow-columns"><section aria-labelledby="collect-heading"><h2 id="collect-heading">Client documents</h2>{intake.map(item=><WorkspaceRow key={item.href} item={item} workspaceId={workspaceId}/>)}</section><section aria-labelledby="review-heading"><h2 id="review-heading">Review and export</h2>{review.map(item=><WorkspaceRow key={item.href} item={item} workspaceId={workspaceId}/>)}</section></div>
  <details className="ca-administration"><summary>Practice settings</summary><nav aria-label="Practice settings"><Link href={hrefFor("/ca/team",workspaceId)}>Team and assignments</Link><Link href={hrefFor("/ca/invites",workspaceId)}>Invitations</Link><Link href={hrefFor("/ca/billing",workspaceId)}>Billing and usage</Link><Link href={hrefFor("/ca/billing/upgrade",workspaceId)}>Compare plans</Link><Link href={hrefFor("/ca/reports",workspaceId)}>Practice reports</Link><Link href={hrefFor("/ca/audit",workspaceId)}>Activity log</Link></nav></details>
 </main>
}
