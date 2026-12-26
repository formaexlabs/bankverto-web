import FilterPanel from '@/app/components/FilterPanel';

import PageHeader from '@/app/components/PageHeader';
import ExportControls from '../../components/ExportControls';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import TransactionTable from './TransactionTable';
import TransactionsViewSegments, {type TransactionViewKey} from './TransactionsViewSegments';
import BulkReviewBanner from './BulkReviewBanner';
import {redirect} from 'next/navigation';
import {filterRangeError} from '@/lib/transaction-filters';
import styles from '@/app/components/RecordWorkbench.module.css';

type Params={
 page?:string;
 q?:string;
 review?:string;
 flow?:string;
 from?:string;
 to?:string;
 min?:string;
 max?:string;
};

export default async function Transactions({searchParams}:{searchParams:Promise<Params>}){
 const raw=Object.fromEntries(Object.entries(await searchParams).map(([key,value])=>[key,Array.isArray(value)?value[0]:value])) as Params;
 const page=Math.max(1,Math.min(10000,Number.parseInt(raw.page||'1',10)||1));
 const size=100;
 const q=(raw.q||'').trim().slice(0,200);
 const review=raw.review==='1';
 const flow=raw.flow==='credit'||raw.flow==='debit'?raw.flow:'';
 const from=raw.from||'',to=raw.to||'',min=raw.min||'',max=raw.max||'';
 const validationError=filterRangeError({from,to,min,max});
 const validRange=!validationError;

 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;

 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className='shell'><div className='card unavailable-card'><h1>Workspace unavailable</h1><Link className='btn' href='/workspaces?choose=1'>View workspaces</Link></div></main>;

 const result=validRange?await supabase.rpc('search_personal_transactions',{
  p_page:page,
  p_page_size:size,
  p_query:q||null,
  p_review_only:review,
  p_direction:flow||null,
  p_from:from||null,
  p_to:to||null,
  p_min_amount:min||null,
  p_max_amount:max||null,
 }):{data:null,error:null};

 const payload=(result.data&&typeof result.data==='object'?result.data:{}) as {count?:number;rows?:unknown[]};
 const rows=Array.isArray(payload.rows)?payload.rows:[];
 const count=Number(payload.count||0);
 const filtered=Boolean(q||review||flow||from||to||min||max);

 const href=(nextPage:number)=>{
  const params=new URLSearchParams();
  if(nextPage>1)params.set('page',String(nextPage));
  if(q)params.set('q',q);
  if(review)params.set('review','1');
  if(flow)params.set('flow',flow);
  if(from)params.set('from',from);
  if(to)params.set('to',to);
  if(min)params.set('min',min);
  if(max)params.set('max',max);
  const query=params.toString();
  return '/transactions'+(query?'?'+query:'');
 };

 const viewHref=(view:'all'|'credit'|'debit'|'review')=>{
  const params=new URLSearchParams(href(1).split('?')[1]||'');
  params.delete('review');params.delete('flow');
  if(view==='review')params.set('review','1');else if(view!=='all')params.set('flow',view);
  const query=params.toString();return '/transactions'+(query?'?'+query:'');
 };
 const selectedView=(review?'review':flow||'all') as TransactionViewKey;
 const views:Array<{view:TransactionViewKey;label:string;href:string}>=[
  {view:'all',label:'All',href:viewHref('all')},
  {view:'credit',label:'Money in',href:viewHref('credit')},
  {view:'debit',label:'Money out',href:viewHref('debit')},
  {view:'review',label:'Needs review',href:viewHref('review')},
 ];
 const resultLabel=count
  ?'Showing '+String((page-1)*size+1)+'–'+String(Math.min(page*size,count))+' of '+String(count)
  :'No matching records';
 const lastPage=Math.max(1,Math.ceil(count/size));
 if(validRange&&!result.error&&page>lastPage)redirect(href(lastPage));
 const bulkFilters={q,review,flow:flow as 'credit'|'debit'|'',from,to,min,max};

 return <main className={'shell dashboard transactions-page '+styles.workbench}>

  <PageHeader iconKey="transactions" className={styles.header}>
   <div><h1>Transactions</h1><p className='muted'>Search your transactions and correct names or categories. Original bank descriptions stay available.</p></div>
   <Link className='btn' href='/transactions?tab=transfers'>Review possible transfers</Link>
  </PageHeader>

  {validationError&&<p role='alert' className='status warn'>{validationError} Correct the filters below and apply them again.</p>}
  {result.error&&<p role='alert' className='status warn'>Transactions could not load. Refresh to try again.</p>}

  <>
   <section className={'ledger-shell '+styles.recordPanel} aria-label="Transaction records">
    <div className={styles.toolbar}>
     <div className={styles.viewGroup}>
      <TransactionsViewSegments items={views} activeView={selectedView}/>
      {review&&validRange&&!result.error&&count>0&&<BulkReviewBanner count={count} filters={bulkFilters}/>}
     </div>
     <ExportControls/>
    </div>
    <div className={styles.filterTitle}><strong>{validRange&&!result.error?`${count} matching record${count===1?'':'s'}`:'Adjust filters'}</strong>{filtered&&<Link href='/transactions'>Reset all filters</Link>}</div>
    <FilterPanel active={Boolean(filtered)} invalid={Boolean(validationError)}><form className='ledger-filters ledger-server-filters' method='get'>
     <label className='ledger-search'><span>Search all records</span><span className='search-control'><input name='q' defaultValue={q} maxLength={200} placeholder='Counterparty or bank reference'/></span></label>
     <label><span>From</span><input type='date' name='from' defaultValue={from}/></label>
     <label><span>To</span><input type='date' name='to' defaultValue={to}/></label>
     <label><span>Flow</span><select name='flow' defaultValue={flow}><option value=''>All</option><option value='credit'>Inflow</option><option value='debit'>Outflow</option></select></label>
     <div className='amount-filter'><span>Amount</span><span className='amount-range'><label>Minimum<input aria-label='Minimum amount' name='min' inputMode='decimal' defaultValue={min}/></label><label>Maximum<input aria-label='Maximum amount' name='max' inputMode='decimal' defaultValue={max}/></label></span></div>
     <label className='review-filter'><span>Review</span><span><input type='checkbox' name='review' value='1' defaultChecked={review}/>Needs review</span></label>
     <div className='ledger-filter-actions'><button className='btn primary' type='submit'>Apply filters</button>{filtered&&<Link className='btn' href='/transactions'>Clear</Link>}</div>
    </form></FilterPanel>
    {!result.error&&validRange&&<><div className='ledger-result-line'><span className='ledger-result-primary'>{resultLabel}</span><span className='ledger-result-secondary'>Search covers all your transactions.</span></div>
    <TransactionTable key={href(page)} initialRows={rows as any[]} hideFilters totalCount={count} bulkFilters={bulkFilters}/></>}
   </section>
   {!result.error&&validRange&&<nav className='pagination' aria-label='Transaction pages'>
    <span>Page {page} of {Math.max(1,Math.ceil(count/size))}</span>
    <div>{page>1&&<Link className='btn' href={href(page-1)}>Previous</Link>}{page*size<count&&<Link className='btn' href={href(page+1)}>Next</Link>}</div>
   </nav>}
  </>
 </main>;
}
