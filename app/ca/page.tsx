import Link from "next/link";
import AppNav from "../components/AppNav";

const intake=[
  {title:"Clients",description:"Client records, assignments and access boundaries.",href:"/ca/clients",meta:"Directory"},
  {title:"Documents",description:"Every statement in its correct client context.",href:"/ca/documents",meta:"Intake"},
  {title:"Requests",description:"Track what is missing and what has arrived.",href:"/ca/requests",meta:"Collection"},
  {title:"Client portal",description:"A focused client-facing document handoff.",href:"/ca/portal",meta:"External"},
];
const review=[
  {title:"Review queue",description:"Resolve low-confidence and duplicate candidates.",href:"/ca/review",meta:"Attention"},
  {title:"Rules",description:"Reusable merchant and categorization logic.",href:"/ca/rules",meta:"Automation"},
  {title:"Reconciliation",description:"Investigate exceptions with an auditable trail.",href:"/ca/reconciliation",meta:"Control"},
  {title:"Ledger mapping",description:"Connect categories to ledger and tax codes.",href:"/ca/ledger",meta:"Output"},
];

function WorkspaceRow({item}:{item:(typeof intake)[number]}){
  return <Link className="workspace-row" href={item.href}><span>{item.meta}</span><div><strong>{item.title}</strong><p>{item.description}</p></div><i aria-hidden="true">↗</i></Link>;
}

export default function CAWorkspaceHome(){return <main className="page ca-home"><AppNav />
  <header className="ca-hero"><div><p>Professional workspace</p><h1>Client work, from intake to ledger.</h1></div><div><p>Keep documents, review decisions and accounting outputs connected to the right client—without turning the workspace into a wall of buttons.</p><div className="ca-hero-actions"><Link className="btn primary" href="/ca/clients">Open client directory</Link><Link className="btn" href="/ca/team">Manage access</Link></div></div></header>
  <section className="ca-workbench"><aside><span>Workflow map</span><h2>A calmer operating surface for recurring work.</h2><p>Move left to right conceptually: collect client files, review the extracted ledger, then prepare clean accounting output.</p><div className="ca-access"><small>Workspace administration</small><Link href="/ca/team">Team & assignments</Link><Link href="/ca/invites">Invitations</Link><Link href="/ca/billing">Usage & access</Link></div></aside><div className="workspace-columns"><section><div className="workspace-title"><span>Collect</span><p>Bring client records into one controlled workspace.</p></div>{intake.map(item=><WorkspaceRow key={item.href} item={item}/>)}</section><section><div className="workspace-title"><span>Review & prepare</span><p>Turn extracted data into audit-ready output.</p></div>{review.map(item=><WorkspaceRow key={item.href} item={item}/>)}</section></div></section>
 </main>}
