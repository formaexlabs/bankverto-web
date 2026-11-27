import Link from 'next/link';
import {billingDestination} from '@/lib/upgrade-routing';

export default function BillingWorkbenchTabs({family,workspaceId,active}:{family:'personal'|'ca';workspaceId?:string;active?:string}){
 const view=active==='plans'?'plans':'usage';
 return <nav className="workbench-tabs" aria-label="Billing views">
  <Link href={billingDestination(family,workspaceId)} aria-current={view==='usage'?'page':undefined}>Usage &amp; history</Link>
  <Link href={billingDestination(family,workspaceId,'plans')} aria-current={view==='plans'?'page':undefined}>Compare plans</Link>
 </nav>;
}
