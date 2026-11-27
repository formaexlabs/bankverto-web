"use client";
import {useSearchParams} from 'next/navigation';
import {Suspense} from 'react';
import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import AccountingExport from '@/app/components/AccountingExport';
import Ledger from '../ledger/page';
import Rules from '../rules/page';
const tabs=[['mapping','Account mapping'],['rules','Saved rules'],['export','Export to Tally']] as const;
function Tally(){
  const params=useSearchParams(),query=Object.fromEntries(params.entries()),tab=tabs.some(([key])=>key===query.tab)?query.tab:'mapping';
  return <div><WorkbenchTabs label="Tally and rules" path="/ca/tally" tabs={tabs} active={tab} query={query}/>
    <div key={params.toString()}>{tab==='rules'?<Rules/>:tab==='export'?<main className="page ca-page"><h1>Export to Tally</h1>{query.workspaceId&&query.clientId?<AccountingExport workspaceId={query.workspaceId} clientId={query.clientId}/>:<p className="card">Choose an active client from the sidebar to prepare Tally vouchers.</p>}</main>:<Ledger/>}</div>
  </div>;
}
export default function TallyPage(){return <Suspense fallback={<p>Loading Tally workspace…</p>}><Tally/></Suspense>}
