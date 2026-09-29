import Link from "next/link";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import AppNav from "../components/AppNav";
import {createClient} from "@/lib/supabase/server";

const intake=[
  {title:"Clients",description:"Client records, assignments and access boundaries.",href:"/ca/clients",meta:"Directory"},
  {title:"Documents",description:"Every statement in its correct client context.",href:"/ca/documents",meta:"Intake"},
  {title:"Requests",description:"Track what is missing and what has arrived.",href:"/ca/requests",meta:"Collection"},
];
const review=[
  {title:"Review queue",description:"Resolve low-confidence and duplicate candidates.",href:"/ca/review",meta:"Attention"},
  {title:"Rules",description:"Reusable merchant and categorization logic.",href:"/ca/rules",meta:"Automation"},
  {title:"Reconciliation",description:"Investigate exceptions with an auditable trail.",href:"/ca/reconciliation",meta:"Control"},
  {title:"Ledger mapping",description:"Connect categories to ledger and tax codes.",href:"/ca/ledger",meta:"Output"},
];

const hrefFor=(href:string,workspaceId:string)=>`${href}?workspaceId=${encodeURIComponent(workspaceId)}`;

function WorkspaceRow({item,workspaceId}:{item:(typeof intake)[number];workspaceId:string}){
  return <Link className="workspace-row" href={hrefFor(item.href,workspaceId)}><span>{item.meta}</span><div><strong>{item.title}</strong><p>{item.description}</p></div><i aria-hidden="true">↗</i></Link>;
}

export default async function CAWorkspaceHome({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)redirect("/login");
 const requested=(await searchParams).workspaceId||(await cookies()).get("bankverto_ca_workspace")?.value;
 const {data:memberships,error}=await s.rpc("get_user_ca_workspaces");
 if(error)return <main className="page"><AppNav/><section className="card"><h1>CA workspace unavailable</h1><p className="muted">Workspace access could not be resolved. Refresh to try again.</p><Link className="btn" href="/workspaces">All workspaces</Link></section></main>;
 const membership=requested?(memberships||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(memberships||[]).find((w:{role:string})=>["owner","admin"].includes(w.role))||(memberships||[])[0];
 if(!membership)return <main className="page"><AppNav/><section className="card"><h1>No CA workspace yet</h1><p className="muted">Create a practice workspace before adding clients or documents.</p><Link className="btn primary" href="/workspaces/new">Create CA workspace</Link></section></main>;
 if(!["owner","admin"].includes(membership.role))redirect(hrefFor("/ca/portal",membership.workspace_id));
 const workspaceId=membership.workspace_id;
 return <main className="page ca-home"><AppNav caWorkspaceId={workspaceId}/>
  <header className="ca-hero"><div><p className="eyebrow">CA PRACTICE / CONTROL ROOM</p><h1>Client work, from intake to ledger.</h1></div><div><p>Keep documents, review decisions and accounting outputs connected to the right client—without turning the workspace into a wall of buttons.</p><div className="ca-hero-actions"><Link className="btn primary" href={hrefFor("/ca/clients",workspaceId)}>Open client directory</Link><Link className="btn" href={hrefFor("/ca/team",workspaceId)}>Manage access</Link></div></div></header>
  <section className="ca-workbench"><aside><span>Workflow map</span><h2>A calmer operating surface for recurring work.</h2><p>Move left to right conceptually: collect client files, review the extracted ledger, then prepare clean accounting output.</p><div className="ca-access"><small>WORKSPACE ADMINISTRATION</small><Link href={hrefFor("/ca/team",workspaceId)}>Team & assignments</Link><Link href={hrefFor("/ca/invites",workspaceId)}>Invitations</Link><Link href={hrefFor("/ca/billing",workspaceId)}>Usage & access</Link><Link href={hrefFor("/ca/reports",workspaceId)}>Practice reports</Link><Link href={hrefFor("/ca/audit",workspaceId)}>Audit trail</Link></div></aside><div className="workspace-columns"><section><div className="workspace-title"><span>Collect</span><p>Bring client records into one controlled workspace.</p></div>{intake.map(item=><WorkspaceRow key={item.href} item={item} workspaceId={workspaceId}/>)}</section><section><div className="workspace-title"><span>Review & prepare</span><p>Turn extracted data into audit-ready output.</p></div>{review.map(item=><WorkspaceRow key={item.href} item={item} workspaceId={workspaceId}/>)}</section></div></section>
 </main>
}
