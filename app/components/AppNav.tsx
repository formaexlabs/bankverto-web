"use client";

import {useEffect,useState} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import Brand from "./Brand";

const personalPrimary=[["Overview","/dashboard"],["Statements","/statements"],["Transactions","/transactions"],["Analytics","/analytics"],["Money Assistant","/assistant"]];
const personalMore=[["Budgets","/budgets"],["Subscriptions","/subscriptions"],["Accounts","/accounts"],["Reports","/reports"]];
const practice=[["Overview","/ca"],["Clients","/ca/clients"],["Documents","/ca/documents"],["Review","/ca/review"],["Requests","/ca/requests"],["Team","/ca/team"],["Invites","/ca/invites"],["Rules","/ca/rules"],["Reconciliation","/ca/reconciliation"],["Ledger","/ca/ledger"],["Audit","/ca/audit"],["Reports","/ca/reports"],["Portal","/ca/portal"],["Usage","/ca/billing"]];
const practicePrimary=practice.slice(0,4);
const practiceMore=practice.slice(4);

export default function AppNav({admin=false,caWorkspaceId}:{admin?:boolean;caWorkspaceId?:string}) {
  const pathname=usePathname();
  const [caUpload,setCaUpload]=useState(false);
  const ca=!!caWorkspaceId||pathname.startsWith("/ca")||pathname==="/upload"&&caUpload;
  const [open,setOpen]=useState(false);
  const [workspace,setWorkspace]=useState("");
  const [workspaceName,setWorkspaceName]=useState("");
  const [clientAccess,setClientAccess]=useState(false);
  const [clientId,setClientId]=useState("");
  const [accessResolved,setAccessResolved]=useState(false);
  useEffect(()=>{setOpen(false);setCaUpload(pathname==="/upload"&&new URLSearchParams(window.location.search).get("ca")==="1");setWorkspace(caWorkspaceId||new URLSearchParams(window.location.search).get("workspaceId")||decodeURIComponent(document.cookie.match(/(?:^|; )bankverto_ca_workspace=([^;]*)/)?.[1]||""))},[pathname,caWorkspaceId]);
  useEffect(()=>{setAccessResolved(!ca);setClientAccess(false);setClientId("");if(!ca||!workspace)return;const controller=new AbortController();fetch("/api/ca/workspaces",{signal:controller.signal,cache:"no-store"}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw Error();const match=(d.workspaces||[]).find((w:{workspace_id:string})=>w.workspace_id===workspace);setWorkspaceName(match?.workspace_name||"CA practice");setClientAccess(!!match&&!["owner","admin"].includes(match.role));setClientId(match?.client_id||"");setAccessResolved(true)}).catch(()=>{setWorkspaceName("CA practice");setAccessResolved(false)});return()=>controller.abort()},[ca,workspace]);
  const active=(href:string)=>pathname===href||href!=="/ca"&&pathname.startsWith(href+"/");
  const caHref=(href:string)=>workspace&&href.startsWith("/ca")?`${href}?workspaceId=${encodeURIComponent(workspace)}`:href;
  return <header className={`app-nav ${open?"menu-open":""}`}>
    <Brand href={ca?caHref("/ca"):"/dashboard"}/>
    <span className="workspace-identity" title={ca?workspaceName:"Personal finance"}>{ca?workspaceName||"CA practice":"Personal"}</span>
    <button className="mobile-menu-button" type="button" aria-expanded={open} aria-controls="app-navigation" aria-label={open?"Close navigation":"Open navigation"} onClick={()=>setOpen(v=>!v)}><span className="menu-lines" aria-hidden="true"><i/><i/></span></button>
    <div id="app-navigation" className="app-nav-panel">
      <nav className="app-nav-main" aria-label={ca?"CA workspace":"Personal workspace"}>
        {(ca?(!accessResolved?[["Overview","/ca"]]:clientAccess?[["Client portal","/ca/portal"],["Documents","/ca/documents"]]:practicePrimary):personalPrimary).map(([label,href])=><Link key={href} className={active(href)?"active":""} aria-current={active(href)?"page":undefined} href={caHref(href)}>{label}</Link>)}
        {ca&&accessResolved&&!clientAccess&&<details className="app-nav-group"><summary className={practiceMore.some(([,href])=>active(href))?"active":""}>More tools <span aria-hidden="true">⌄</span></summary><div className="app-nav-menu">{practiceMore.map(([label,href])=><Link key={href} className={active(href)?"active":""} href={caHref(href)}>{label}</Link>)}</div></details>}
        {!ca&&<details className="app-nav-group"><summary className={personalMore.some(([,href])=>active(href))?"active":""}>Planning <span aria-hidden="true">⌄</span></summary><div className="app-nav-menu">{personalMore.map(([label,href])=><Link key={href} className={active(href)?"active":""} href={href}>{label}</Link>)}</div></details>}
      </nav>
      <div className="app-nav-actions"><Link className="app-nav-link workspace-change" href="/workspaces">Switch workspace</Link><Link className={active("/settings")?"app-nav-link active":"app-nav-link"} href="/settings">Settings</Link>{admin&&<Link className="app-nav-link" href="/admin">Admin</Link>}<Link className="btn primary app-upload" href={ca?(clientAccess&&clientId?`/ca/upload?workspaceId=${encodeURIComponent(workspace)}&clientId=${encodeURIComponent(clientId)}`:caHref("/ca/upload")):"/upload"}><span>Upload</span><span aria-hidden="true">↗</span></Link></div>
    </div>
  </header>;
}
