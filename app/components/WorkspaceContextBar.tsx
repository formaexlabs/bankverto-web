'use client';

import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {ChevronRight} from 'lucide-react';

const pages:Record<string,string>={
 '/dashboard':'Overview','/statements':'Statements','/transactions':'Transactions',
 '/analytics':'Analytics','/assistant':'Money Assistant','/budgets':'Budgets',
 '/subscriptions':'Subscriptions','/accounts':'Accounts','/reports':'Reports',
 '/merchant-memory':'Merchant memory','/upload':'Upload personal statements','/settings':'Settings',
 '/billing':'Billing and usage','/billing/upgrade':'Compare plans','/admin':'Administration',
 '/admin/coverage':'Format coverage','/admin/diagnostics':'Service diagnostics','/ca':'Overview','/ca/clients':'Clients',
 '/ca/documents':'Statements','/ca/review':'Review queue','/ca/reconciliation':'Reconciliation',
 '/ca/ledger':'Ledger mapping','/ca/rules':'Rules','/ca/team':'Team',
 '/ca/invoices':'Invoice matching','/ca/reports':'Reports','/ca/audit':'Audit trail','/ca/billing':'Billing and usage',
 '/ca/billing/upgrade':'Compare plans','/ca/settings':'Settings','/ca/support':'Support',
 '/ca/portal':'Client portal','/ca/upload':'Upload statements',
};

export default function WorkspaceContextBar(){
 const pathname=usePathname(),query=useSearchParams();
 const ca=pathname.startsWith('/ca')||pathname==='/upload'&&query.get('ca')==='1';
 const workspaceId=query.get('workspaceId');
 const href=(path:string)=>ca&&workspaceId?path+'?'+new URLSearchParams({workspaceId}):path;
 const title=pages[pathname]||(pathname.startsWith('/statements/')?'Statement review':pathname.startsWith('/ca/documents/')?'Document review':pathname.startsWith('/accounts/')?'Account overview':'Workspace');
 return <div className="workspace-context-bar">
  <nav aria-label="Breadcrumb" className="workspace-breadcrumb">
   <Link href={ca?href('/ca'):'/dashboard'}>{ca?'CA practice':'Personal finance'}</Link>
   <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true"/>
   <span aria-current="page">{title}</span>
  </nav>
 </div>;
}
