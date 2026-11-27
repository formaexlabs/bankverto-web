'use client';

import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {ChevronRight} from 'lucide-react';
import styles from './WorkspaceContextBar.module.css';

const pages:Record<string,string>={
 '/dashboard':'Overview','/statements':'Statements','/transactions':'Transactions',
 '/analytics':'Analytics','/assistant':'Money Assistant','/budgets':'Budgets',
 '/subscriptions':'Subscriptions','/accounts':'Accounts','/reports':'Reports',
 '/merchant-memory':'Merchant memory','/upload':'Upload personal statements','/settings':'Settings','/support':'Support',
 '/billing':'Billing and usage','/billing/upgrade':'Compare plans','/admin':'Administration',
 '/admin/coverage':'Format coverage','/admin/diagnostics':'Service diagnostics','/ca':'Overview','/ca/clients':'Clients',
 '/ca/documents':'Statements','/ca/review':'Review queue','/ca/reconciliation':'Reconciliation',
 '/ca/ledger':'Account mapping','/ca/rules':'Saved rules','/ca/books':'Books & matching','/ca/tally':'Tally & rules','/plan':'Plan',
 '/ca/invoices':'Invoice matching','/ca/reports':'Reports','/ca/audit':'Activity history','/ca/billing':'Billing and usage',
 '/ca/billing/upgrade':'Compare plans','/ca/settings':'Settings','/ca/support':'Support',
 '/ca/portal':'Client portal','/ca/upload':'Upload statements',
};

export default function WorkspaceContextBar(){
 const pathname=usePathname(),query=useSearchParams();
 const ca=pathname.startsWith('/ca')||pathname==='/upload'&&query.get('ca')==='1';
 const workspaceId=query.get('workspaceId');
 const href=(path:string)=>{if(path==='/statements')return '/transactions?tab=statements';const params=new URLSearchParams();if(ca&&workspaceId)params.set('workspaceId',workspaceId);const clientId=query.get('clientId');if(ca&&clientId)params.set('clientId',clientId);return path+(params.size?'?'+params:'');};
 const parent=pathname.startsWith('/statements/')?'/statements':pathname.startsWith('/ca/documents/')?'/ca/documents':pathname.startsWith('/accounts/')?'/accounts':pathname.startsWith('/ca/clients/')?'/ca/clients':null;
 const title=ca&&pathname==='/upload'?'Upload client statements':pages[pathname]||(parent==='/statements'?'Statement review':parent==='/ca/documents'?'Document review':parent==='/accounts'?'Account overview':parent==='/ca/clients'?'Client overview':'Workspace');
 if(!parent)return null;
 return <div className={"workspace-context-bar detail-breadcrumb "+styles.detail}>
  <nav aria-label="Breadcrumb" className="workspace-breadcrumb">
   <Link href={ca?href('/ca'):'/dashboard'}>{ca?'CA practice':'Personal finance'}</Link>
   <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true"/>
   {parent&&<><Link href={href(parent)}>{pages[parent]}</Link><ChevronRight size={14} strokeWidth={1.5} aria-hidden="true"/></>}
   <span aria-current="page">{title}</span>
  </nav>
 </div>;
}
