"use client";
import Link from "next/link";
import Brand from "./Brand";
import {isAuthShellPage} from "@/lib/public-shell";
import {Suspense} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {isProtectedPage} from "@/lib/navigation";
import {ArrowRight,ArrowUpRight,Plus} from "lucide-react";

const product=[
 ["Pricing","/pricing"],
 ["Statement to Excel","/bank-statement-to-excel"],
 ["How it works","/#workflow"],
 ["Workspace options","/#built-for"],
];
const practice=[
 ["Workspace overview","/#built-for"],
 ["CA plans","/pricing"],
 ["Create a practice","/signup?next=%2Fworkspaces%2Fnew"],
 ["Ask about your practice","/contact"],
];
const trust=[
 ["Policies","/policies"],
 ["Service providers","/subprocessors"],
 ["Help","/support"],
 ["Contact","/contact"],
];
const legal=[
 ["Privacy policy","/privacy"],
 ["Terms & software licence","/terms"],
 ["Refunds & cancellation","/refunds"],
 ["Cookies","/cookies"],
];
const groups=[
 {title:"Product",label:"Product and pricing",links:product},
 {title:"CA practice",label:"CA practice",links:practice},
 {title:"Help and policies",label:"Trust and support",links:trust},
];

function FooterContent(){
 const pathname=usePathname(),query=useSearchParams();
 if(isAuthShellPage(pathname))return null;
 if(isProtectedPage(pathname)){const ca=pathname.startsWith("/ca")||pathname==="/upload"&&query.get("ca")==="1";const workspaceId=query.get("workspaceId");const helpHref=ca?"/ca/support"+(workspaceId?"?"+new URLSearchParams({workspaceId}):""):"/support";return <footer className="workspace-footer"><span>Bankverto · {pathname.startsWith("/workspaces")?"Workspaces":ca?"CA practice":"Personal workspace"}</span><nav aria-label="Workspace footer"><Link href="/policies">Policies &amp; agreement</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refunds">Refunds & cancellation</Link><Link href={helpHref}>Help</Link><Link href="/contact">Contact</Link><Link href="/cookies">Cookies</Link></nav></footer>}
 return <footer className="global-footer reference-footer">
 <div className="footer-callouts">
  <Link href="/bank-statement-to-excel" className="footer-callout"><div><h2>Start with a statement</h2><p>Upload your file, review the transactions and export your records.</p></div><span className="footer-callout-arrow"><ArrowRight size={24} aria-hidden="true"/></span><ArrowUpRight className="footer-callout-motif" aria-hidden="true"/></Link>
  <Link href="/signup?next=%2Fworkspaces%2Fnew" className="footer-callout"><div><h2>A place for your practice</h2><p>Keep client statements and reviews together in a CA workspace.</p></div><span className="footer-callout-arrow"><ArrowRight size={24} aria-hidden="true"/></span><ArrowUpRight className="footer-callout-motif" aria-hidden="true"/></Link>
 </div>
 <div className="global-footer-grid">
  <section className="footer-brand-column"><Brand href="/" className="footer-brand"/></section>
  <div className="footer-links-panel">
   <div className="footer-links-desktop">{groups.map(group=><nav key={group.title} aria-label={group.label+" footer"}><span className="footer-kicker">{group.title}</span>{group.links.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>)}</div>
   <div className="footer-links-mobile">{groups.map(group=><details key={group.title}><summary>{group.title}<Plus size={18} aria-hidden="true"/></summary><nav aria-label={group.label+" mobile footer"}>{group.links.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav></details>)}</div>
  </div>
 </div>
 <div className="global-footer-bottom"><span>© {new Date().getFullYear()} Formaexlabs · Bankverto</span><nav aria-label="Legal">{legal.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav></div>
 <div className="footer-wordmark" aria-hidden="true">Bankverto</div>
 </footer>}

export default function Footer(){return <Suspense fallback={null}><FooterContent/></Suspense>}
