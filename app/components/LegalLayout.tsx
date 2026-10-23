import Link from 'next/link';
import Brand from './Brand';
import SupportContact from './SupportContact';
import BusinessDisclosure from './BusinessDisclosure';

type Props={
 title:string;children:React.ReactNode;summary?:string;version:string;
 reviewed?:string;showContact?:boolean;contents?:ReadonlyArray<{id:string;label:string}>;
};

export default function LegalLayout({title,children,summary,version,reviewed,showContact=true,contents}:Props){
 return <main className="shell legal-page">
  <nav className="nav" aria-label="Policy navigation"><Brand/><Link href="/policies">All policies</Link><Link href="/contact">Contact</Link></nav>
  <article className="card legal-card">
   <header className="policy-heading"><h1>{title}</h1><p className="muted">Version: {version}{reviewed&&reviewed!==version&&<> · Last reviewed: {reviewed}</>}</p></header>
   {summary&&<aside className="legal-summary" aria-label="At a glance"><p>{summary}</p></aside>}
   {contents&&<nav className="policy-contents" aria-label="On this page"><h2>On this page</h2><ul>{contents.map(({id,label})=><li key={id}><Link href={'#'+id}>{label}</Link></li>)}</ul></nav>}
   {children}
   {showContact&&<><BusinessDisclosure/><SupportContact/></>}
   <hr/><nav className="auth-legal" aria-label="Related policies"><Link href="/terms">Terms & software licence</Link><Link href="/privacy">Privacy</Link><Link href="/subprocessors">Service providers</Link><Link href="/refunds">Refunds & cancellation</Link><Link href="/cookies">Cookies</Link><Link href="/contact">Contact</Link></nav>
  </article>
 </main>;
}
