"use client";
import {useSearchParams} from 'next/navigation';
import {Suspense} from 'react';
import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import styles from './CABooks.module.css';
import Review from '../review/ReviewView';
import Reconciliation from '../reconciliation/ReconciliationView';
import Invoices from '../invoices/InvoicesView';
const tabs=[['review','Review queue'],['reconciliation','Reconciliation'],['invoices','Invoice matching']] as const;
function Books(){
  const params=useSearchParams(),query=Object.fromEntries(params.entries()),tab=tabs.some(([key])=>key===query.tab)?query.tab:'review';
  return <div className={styles.books}><WorkbenchTabs label="CA books workflow" path="/ca/books" tabs={tabs} active={tab} query={query}/>
    <div key={params.toString()}>{tab==='reconciliation'?<Reconciliation/>:tab==='invoices'?<Invoices/>:<Review/>}</div>
  </div>;
}
export default function BooksPage(){return <Suspense fallback={<p>Loading books…</p>}><Books/></Suspense>}
