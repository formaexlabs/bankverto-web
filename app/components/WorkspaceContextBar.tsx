'use client';

import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {ChevronRight,LifeBuoy,Repeat2} from 'lucide-react';

const pages:Record<string,string>={
 '/dashboard':'Overview','/statements':'Statements','/transactions':'Transactions',
 '/analytics':'Cash flow','/assistant':'Money Assistant','/budgets':'Budgets',
 '/subscriptions':'Subscriptions','/accounts':'Accounts','/reports':'Reports',
 '/merchant-memory':'Merchant memory','/upload':'Upload statements','/settings':'Settings',
 '/billing':'Billing and usage','/billing/upgrade':'Compare plans','/admin':'Administration',
 '/admin/coverage':'Format coverage','/ca':'Overview','/ca/clients':'Clients',
 '/ca/documents':'Documents','/ca/review':'Review queue','/ca/reconciliation':'Reconciliation',
 '/ca/ledger':'Ledger mapping','/ca/rules':'Rules','/ca/team':'Team',
 '/ca/reports':'Reports','/ca/audit':'Audit trail','/ca/billing':'Billing and usage',
 '/ca/billing/upgrade':'Compare plans','/ca/settings':'Settings','/ca/support':'Support',
 '/ca/portal':'Client portal','/ca/upload':'Upload statements',
};

export default function WorkspaceContextBar(){
 const pathname=usePathname(),query=useSearchParams();
 const ca=pathname.startsWith('/ca')||pathname==='/upload'&&query.get('ca')==='1';
 const workspaceId=query.get('workspaceId');
 const href=(path:string)=>ca&&workspaceId?path+'?'+new URLSearchParams({workspaceId}):path;
 const title=pages[pathname]||(pathname.startsWith('/statements/')?'Statement review':pathname.startsWith('/ca/documents/')?'Document review':'Workspace');
 return <div className="workspace-context-bar">
  <nav aria-label="Breadcrumb" className="workspace-breadcrumb">
   <Link href={ca?href('/ca'):'/dashboard'}>{ca?'CA practice':'Personal finance'}</Link>
   <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true"/>
   <span aria-current="page">{title}</span>
  </nav>
  <nav className="workspace-context-actions" aria-label="Workspace shortcuts">
   <Link href={ca?href('/ca/support'):'/support'}><LifeBuoy size={16} strokeWidth={1.5} aria-hidden="true"/><span>Help</span></Link>
   <Link href="/workspaces"><Repeat2 size={16} strokeWidth={1.5} aria-hidden="true"/><span>Workspaces</span></Link>
  </nav>
 </div>;
}
