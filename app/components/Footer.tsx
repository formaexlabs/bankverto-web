"use client";
import Link from "next/link";
import Brand from "./Brand";
import {Suspense} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {isProtectedPage} from "@/lib/navigation";
import {SUPPORT_EMAIL,SUPPORT_EMAIL_URL} from '@/lib/contact';

const product=[
 ["Upload & process","/upload"],
 ["Transactions","/transactions"],
 ["Analytics","/analytics"],
 ["Reports","/reports"],["Exports in Transactions","/transactions"],
];
const practice=[
 ["Practice overview","/ca"],
 ["Clients","/ca/clients"],
 ["Reconciliation","/ca/reconciliation"],
 ["Review queue","/ca/review"],
];
const trust=[
 ["Privacy","/privacy"],
 ["Terms","/terms"],
 ["Cookies","/cookies"],
 ["Help","/support"],
];

function FooterContent(){
 const pathname=usePathname(),query=useSearchParams();
 if(isProtectedPage(pathname)){const ca=pathname.startsWith("/ca")||pathname==="/upload"&&query.get("ca")==="1",id=query.get("workspaceId"),settings=ca?"/ca/settings"+(id?"?"+new URLSearchParams({workspaceId:id}):""):"/settings";return <footer className="workspace-footer"><span>Bankverto · {pathname.startsWith("/workspaces")?"Workspaces":ca?"CA practice":"Personal workspace"}</span><nav aria-label="Workspace footer"><Link href={settings}>Settings</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><a href={SUPPORT_EMAIL_URL}>Help</a><button type="button" onClick={()=>window.dispatchEvent(new Event("bankverto:cookie-preferences"))}>Cookie choices</button></nav></footer>}
 return <footer className="global-footer">
 <div className="global-footer-grid">
  <section className="footer-brand-column"><Brand href="/" className="footer-brand"/><p>Upload bank statements, check the transactions and export your records. Original descriptions stay available for review.</p><span className="telemetry-pill"><i aria-hidden="true"/>Bank statements and transaction review</span></section>
  <nav aria-label="Personal finance"><span className="footer-kicker">PERSONAL FINANCE</span>{product.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>
  <nav aria-label="CA practice"><span className="footer-kicker">CA PRACTICE</span>{practice.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>
  <nav aria-label="Trust and support"><span className="footer-kicker">TRUST / SUPPORT</span>{trust.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}<a href={SUPPORT_EMAIL_URL}>{SUPPORT_EMAIL}</a></nav>
 </div>
 <div className="global-footer-bottom"><span>© {new Date().getFullYear()} FORMAEXLABS / BANKVERTO</span><span>PERSONAL FINANCE + ACCOUNTING WORKSPACES</span><div><button type="button" className="footer-cookie-choices" onClick={()=>window.dispatchEvent(new Event("bankverto:cookie-preferences"))}>COOKIE CHOICES</button><Link href="/pricing">PRICING</Link><Link href="/support">SUPPORT</Link></div></div>
 </footer>}

export default function Footer(){return <Suspense fallback={null}><FooterContent/></Suspense>}
