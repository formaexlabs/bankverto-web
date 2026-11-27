import Link from 'next/link';
import {ArrowUpRight,LockKeyhole} from 'lucide-react';
import type {ReactNode} from 'react';

export type AccessItem={title:string;description:string};

export default function AccessPanel({title,description,plan,items=[],action,secondary,note}:{title:string;description:string;plan?:string;items?:AccessItem[];action?:ReactNode;secondary?:ReactNode;note?:string}){
 return <section className={`access-panel ${items.length?'':'access-panel-simple'}`}>
  <div className="access-intro">
   <span className="access-label"><LockKeyhole size={15} aria-hidden="true"/>{plan?`Included in ${plan}`:'Access required'}</span>
   <h2>{title}</h2><p>{description}</p>
   <div className="access-actions">{action}{secondary}</div>
   {note&&<p className="access-note">{note}</p>}
  </div>
  {items.length>0&&<div className="access-contents"><h3>What you can do</h3><dl>{items.map(item=><div key={item.title}><dt>{item.title}</dt><dd>{item.description}</dd></div>)}</dl></div>}
 </section>;
}

export function PersonalReportAccess(){
 return <AccessPanel plan="Personal Pro" title="Review a period in one report" description="Bring your cash flow, spending and source checks together before exporting your records."
  items={[{title:'Cash flow summary',description:'Money in, spending and net movement for your selected dates.'},{title:'Spending breakdown',description:'Your leading categories and counterparties, with transaction counts.'},{title:'Source checks',description:'Statements still processing, rows to review and possible duplicates.'}]}
  action={<Link className="btn primary" href="/settings?tab=billing&billingView=plans">Compare Personal plans <ArrowUpRight size={16} aria-hidden="true"/></Link>}
  secondary={<Link className="access-secondary" href="/analytics">Open analytics</Link>}
  note="Report access depends on your Personal plan. Plan availability is shown before checkout."/>;
}
