"use client";
import {useSearchParams} from 'next/navigation';
import {Suspense} from 'react';
import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import TallyClientProfile from '@/app/components/TallyClientProfile';
import AccountingExport from '@/app/components/AccountingExport';
import Ledger from '../ledger/LedgerView';
import Rules from '../rules/RulesView';
import styles from '../rules/CARules.module.css';
const tabs=[['mapping','Account mapping'],['rules','Saved rules'],['export','Export to Tally']] as const;
function Tally(){
  const params=useSearchParams(),query=Object.fromEntries(params.entries()),tab=tabs.some(([key])=>key===query.tab)?query.tab:'mapping';
  return <div className={styles.tally}><WorkbenchTabs label="Tally and rules" path="/ca/tally" tabs={tabs} active={tab} query={query}/>
    <div key={params.toString()}>{tab==='rules'?<Rules/>:tab==='export'?<main className="page ca-page"><h1>Export to Tally</h1>{query.workspaceId&&query.clientId?<AccountingExport workspaceId={query.workspaceId} clientId={query.clientId}/>:<p className="card">Choose an active client from the sidebar to prepare Tally vouchers.</p>}</main>:<>{query.workspaceId&&query.clientId&&<main className="page ca-page"><TallyClientProfile workspaceId={query.workspaceId} clientId={query.clientId}/></main>}<Ledger/></>}</div>
  </div>;
}
export default function TallyPage(){return <Suspense fallback={<p>Loading Tally workspace…</p>}><Tally/></Suspense>}
