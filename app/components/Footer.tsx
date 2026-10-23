"use client";
import Link from "next/link";
import Brand from "./Brand";
import {Suspense} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {isProtectedPage} from "@/lib/navigation";

const product=[
 ["Pricing","/pricing"],
 ["Upload & process","/upload"],
 ["Transactions","/transactions"],
 ["Analytics","/analytics"],
];
const practice=[
 ["Practice overview","/ca"],
 ["Clients","/ca/clients"],
 ["Reconciliation","/ca/reconciliation"],
 ["Review queue","/ca/review"],
];
const trust=[
 ["Policies","/policies"],
 ["Privacy","/privacy"],
 ["Terms & software licence","/terms"],
 ["Service providers","/subprocessors"],
 ["Refunds & cancellation","/refunds"],
 ["Cookies","/cookies"],
 ["Help","/support"],
 ["Contact","/contact"],
];

function FooterContent(){
 const pathname=usePathname(),query=useSearchParams();
 if(isProtectedPage(pathname)){const ca=pathname.startsWith("/ca")||pathname==="/upload"&&query.get("ca")==="1";const workspaceId=query.get("workspaceId");const helpHref=ca?"/ca/support"+(workspaceId?"?"+new URLSearchParams({workspaceId}):""):"/support";return <footer className="workspace-footer"><span>Bankverto · {pathname.startsWith("/workspaces")?"Workspaces":ca?"CA practice":"Personal workspace"}</span><nav aria-label="Workspace footer"><Link href="/policies">Policies &amp; agreement</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refunds">Refunds & cancellation</Link><Link href={helpHref}>Help</Link><Link href="/contact">Contact</Link><Link href="/cookies">Cookies</Link></nav></footer>}
 return <footer className={`global-footer${pathname==="/"?" landing-footer":""}`}>
 <div className="global-footer-grid">
  <section className="footer-brand-column"><Brand href="/" className="footer-brand"/><p>Statement processing and financial review for personal and CA workspaces.</p></section>
  <nav aria-label="Product and pricing"><span className="footer-kicker">Product</span>{product.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>
  <nav aria-label="CA practice"><span className="footer-kicker">CA practice</span>{practice.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>
  <nav aria-label="Trust and support"><span className="footer-kicker">Help and policies</span>{trust.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>
 </div>
 <div className="global-footer-bottom"><span>© {new Date().getFullYear()} Formaexlabs · Bankverto</span></div>
 </footer>}

export default function Footer(){return <Suspense fallback={null}><FooterContent/></Suspense>}
