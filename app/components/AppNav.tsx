"use client";

import {useEffect,useState} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import Brand from "./Brand";

const primary=[
  ["Overview","/dashboard"],
  ["Transactions","/transactions"],
  ["Analytics","/analytics"],
  ["Money Assistant","/assistant"],
];
const caLinks=[
  ["Workspace","/ca"],["Clients","/ca/clients"],["Documents","/ca/documents"],["Review queue","/ca/review"],
  ["Requests","/ca/requests"],["Team","/ca/team"],["Invites","/ca/invites"],["Rules","/ca/rules"],
  ["Reconciliation","/ca/reconciliation"],["Ledger mapping","/ca/ledger"],["Client portal","/ca/portal"],["Usage","/ca/billing"],
];

function NavIcon({name}:{name:"menu"|"upload"}){
  if(name==="upload")return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 13V3m0 0L6.5 6.5M10 3l3.5 3.5M4 11.5v4h12v-4"/></svg>;
  return <span className="menu-lines" aria-hidden="true"><i/><i/></span>;
}

export default function AppNav({admin=false}:{admin?:boolean}) {
  const pathname=usePathname();
  const [open,setOpen]=useState(false);
  useEffect(()=>setOpen(false),[pathname]);
  const active=(href:string)=>href==="/ca"?pathname===href:pathname===href||pathname.startsWith(href+"/");
  return <header className={`app-nav ${open?"menu-open":""}`}>
    <Brand />
    <button className="mobile-menu-button" type="button" aria-expanded={open} aria-controls="app-navigation" aria-label={open?"Close navigation":"Open navigation"} onClick={()=>setOpen(v=>!v)}><NavIcon name="menu"/></button>
    <div id="app-navigation" className="app-nav-panel">
      <nav className="app-nav-main" aria-label="Primary">
        {primary.map(([label,href])=><Link key={href} className={active(href)?"active":""} href={href}>{label}</Link>)}
        <details className="app-nav-group" open={pathname.startsWith("/ca")&&open?true:undefined}>
          <summary className={pathname.startsWith("/ca")?"active":""}>CA Workspace <span aria-hidden="true">⌄</span></summary>
          <div className="app-nav-menu">{caLinks.map(([label,href])=><Link key={href} className={active(href)?"active":""} href={href}>{label}</Link>)}</div>
        </details>
      </nav>
      <div className="app-nav-actions"><Link className={active("/settings")?"app-nav-link active":"app-nav-link"} href="/settings">Settings</Link>{admin&&<Link className="app-nav-link" href="/admin">Admin</Link>}<Link className="btn primary app-upload" href="/upload"><span>Upload</span><NavIcon name="upload"/></Link></div>
    </div>
  </header>;
}
