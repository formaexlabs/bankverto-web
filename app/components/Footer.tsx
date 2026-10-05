"use client";
import Link from "next/link";
import Brand from "./Brand";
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
 ["Help & requests","/support"],
];

export default function Footer(){return <footer className="global-footer">
 <div className="global-footer-grid">
  <section className="footer-brand-column"><Brand href="/" className="footer-brand"/><p>Turn financial source documents into structured records you can inspect, correct and export—without losing the connection to the original evidence.</p><span className="telemetry-pill"><i aria-hidden="true"/>SOURCE EVIDENCE → REVIEWABLE RECORD</span></section>
  <nav aria-label="Personal finance"><span className="footer-kicker">PERSONAL FINANCE</span>{product.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>
  <nav aria-label="CA practice"><span className="footer-kicker">CA PRACTICE</span>{practice.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav>
  <nav aria-label="Trust and support"><span className="footer-kicker">TRUST / SUPPORT</span>{trust.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}<a href={SUPPORT_EMAIL_URL}>{SUPPORT_EMAIL}</a></nav>
 </div>
 <div className="global-footer-bottom"><span>© {new Date().getFullYear()} FORMAEXLABS / BANKVERTO</span><span>PERSONAL FINANCE + ACCOUNTING WORKSPACES</span><div><button type="button" className="footer-cookie-choices" onClick={()=>window.dispatchEvent(new Event("bankverto:cookie-preferences"))}>COOKIE CHOICES</button><Link href="/pricing">PRICING</Link><Link href="/support">SUPPORT</Link></div></div>
 </footer>}
