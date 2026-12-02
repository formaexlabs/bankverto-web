"use client";
import Link from "next/link";
import Brand from "./Brand";
import {Suspense} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {isProtectedPage} from "@/lib/navigation";
import {Plus} from "lucide-react";

const product=[
 ["Features","/features"],
 ["Pricing","/pricing"],
];
const converters=[
 ["All bank converters","/converters"],
 ["Bank Statement to Excel","/features/pdf-bank-statement-converter"],
 ["Image to Excel","/features/image-bank-statement-converter"],
 ["Bank Statement to Tally XML","/features/bank-statement-to-tally-xml"],
 ["Bank Export Converter","/features/bank-export-converter"],
];
const practice=[
 ["Personal Finance","/personal-finance"],
 ["CA Workspace","/accountant-workspace"],
 ["Subscription Tracker","/personal-finance/subscription-tracker"],
 ["Money Assistant","/personal-finance/ai-money-assistant"],
];
const trust=[
 ["Help","/support"],
 ["Contact","/contact"],
];
const legal=[
 ["Privacy policy","/privacy"],
 ["Terms & software licence","/terms"],
 ["Refunds & cancellation","/terms#refunds"],
];
const groups=[
 {title:"Product",label:"Product and pricing",links:product},
 {title:"Converters",label:"Statement converters",links:converters},
 {title:"Workspaces",label:"Finance and accounting workspaces",links:practice},
 {title:"Support",label:"Help and contact",links:trust},
];

function FooterContent(){
 const pathname=usePathname(),query=useSearchParams();
 if(isProtectedPage(pathname)){const ca=pathname.startsWith("/ca")||pathname==="/upload"&&query.get("ca")==="1";const workspaceId=query.get("workspaceId");const helpParams=new URLSearchParams({tab:"support"});if(ca&&workspaceId)helpParams.set("workspaceId",workspaceId);const helpHref=(ca?"/ca/settings":"/settings")+"?"+helpParams.toString();return <footer className="workspace-footer"><span>Bankverto · {pathname.startsWith("/workspaces")?"Workspaces":ca?"CA practice":"Personal workspace"}</span><nav aria-label="Workspace footer"><Link href="/policies">Policies &amp; agreement</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refunds">Refunds & cancellation</Link><Link href={helpHref}>Help</Link><Link href="/contact">Contact</Link><Link href="/privacy#cookies">Cookies</Link></nav></footer>}
 return <footer className="global-footer reference-footer">
 <div className="global-footer-grid">
  <section className="footer-brand-column"><Brand href="/" className="footer-brand"/><p>Bank statements, organized.</p></section>
  <div className="footer-links-panel">
   <div className="footer-links-desktop">{groups.map(group=><nav key={group.title} aria-label={group.label}><span className="footer-kicker">{group.title}</span>{group.links.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>)}</div>
   <div className="footer-links-mobile">{groups.map(group=><details key={group.title}><summary>{group.title}<Plus size={18} aria-hidden="true"/></summary><nav aria-label={group.label}>{group.links.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav></details>)}</div>
  </div>
 </div>
 <div className="global-footer-bottom"><span>© {new Date().getFullYear()} Formaexlabs · Bankverto</span><nav aria-label="Legal">{legal.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav></div>
 </footer>}

export default function Footer(){return <Suspense fallback={null}><FooterContent/></Suspense>}
