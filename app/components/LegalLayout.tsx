import "./PublicLegalRules.css";
import Link from 'next/link';
import Brand from './Brand';
import SupportContact from './SupportContact';
import BusinessDisclosure from './BusinessDisclosure';
import {Children,cloneElement,isValidElement,type ReactNode} from 'react';
import {BookOpen,ChevronDown} from 'lucide-react';

type Props={
 title:string;children:React.ReactNode;summary?:string;version:string;
 reviewed?:string;showContact?:boolean;contents?:ReadonlyArray<{id:string;label:string}>;
};

export default function LegalLayout({title,children,summary,version,reviewed,showContact=true,contents}:Props){
 const headings:Array<{id:string;label:string}>=[];
 const body=Children.map(children,(child,index)=>{
  if(!isValidElement<{id?:string;children?:ReactNode}>(child)||child.type!=='h2')return child;
  const label=Children.toArray(child.props.children).filter(value=>typeof value==='string'||typeof value==='number').join(' ');
  const id=child.props.id||'section-'+index;
  if(label)headings.push({id,label});
  return cloneElement(child,{id});
 });
 const labels=new Map(contents?.map(item=>[item.id,item.label]));
 const links=[...headings.map(item=>({...item,label:labels.get(item.id)||item.label})),...(contents||[]).filter(item=>!headings.some(heading=>heading.id===item.id))];
 const indexLinks=<ul>{links.map(({id,label})=><li key={id}><a href={'#'+id}>{label}</a></li>)}</ul>;
 return <main className="shell legal-page">
  <nav className="nav" aria-label="Policy navigation"><Brand/><Link href="/policies">All policies</Link><a href="mailto:support@bankverto.com">Contact</a></nav>
  <article className="card legal-card">
   <header className="policy-heading" id="policy-top"><span className="policy-symbol" aria-hidden="true"><BookOpen size={28}/></span><div><h1>{title}</h1><p className="muted">Version: {version}{reviewed&&reviewed!==version&&<> · Last reviewed: {reviewed}</>}</p></div></header>
   {summary&&<aside className="legal-summary" aria-label="At a glance"><p>{summary}</p></aside>}
   <div className={links.length?'policy-layout':'policy-layout policy-layout-simple'}>
   {links.length>0&&<aside className="policy-index"><nav className="policy-index-desktop" aria-label="On this page"><h2>On this page</h2>{indexLinks}</nav><details className="policy-index-mobile"><summary>On this page<ChevronDown size={18} aria-hidden="true"/></summary><nav aria-label="On this page">{indexLinks}</nav></details></aside>}
   <div className="policy-body">{body}{showContact&&<><BusinessDisclosure/><SupportContact/></>}</div>
   </div>
   <div className="policy-end"><a href="#policy-top">Back to top ↑</a></div>
   <hr/><nav className="auth-legal" aria-label="Related policies"><Link href="/terms">Terms & software licence</Link><Link href="/privacy">Privacy</Link><Link href="/privacy#subprocessors">Service providers</Link><Link href="/terms#billing-refunds">Refunds & cancellation</Link><Link href="/privacy#cookies">Cookies</Link><a href="mailto:support@bankverto.com">Contact</a></nav>
  </article>
 </main>;
}
