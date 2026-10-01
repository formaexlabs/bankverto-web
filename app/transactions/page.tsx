import ExportControls from '../components/ExportControls';
import AppNav from '../components/AppNav';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import TransactionTable from './TransactionTable';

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

const DATE=/^\d{4}-\d{2}-\d{2}$/;
const MONEY=/^\d{1,15}(?:\.\d{1,3})?$/;

export default async function Transactions({searchParams}:{searchParams:Promise<Params>}){
 const raw=await searchParams;
 const page=Math.max(1,Math.min(10000,Number.parseInt(raw.page||'1',10)||1));
 const size=100;
 const q=(raw.q||'').trim().slice(0,200);
 const review=raw.review==='1';
 const flow=raw.flow==='credit'||raw.flow==='debit'?raw.flow:'';
 const from=raw.from&&DATE.test(raw.from)?raw.from:'';
 const to=raw.to&&DATE.test(raw.to)?raw.to:'';
 const min=raw.min&&MONEY.test(raw.min)&&Number(raw.min)>=0?raw.min:'';
 const max=raw.max&&MONEY.test(raw.max)&&Number(raw.max)>=0?raw.max:'';
 const validRange=!(from&&to&&from>to)&&!(min&&max&&Number(min)>Number(max));

 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;

 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className='shell'><AppNav/><div className='card unavailable-card'><h1>Workspace unavailable</h1><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;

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
 }):{data:null,error:{message:'Invalid filter range'}};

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

 const resultLabel=count
  ?'Showing '+String((page-1)*size+1)+'–'+String(Math.min(page*size,count))+' of '+String(count)
  :'No matching records';

 return <main className='shell dashboard transactions-page'>
  <AppNav/>
  <div className='topline'>
   <div><div className='eyebrow'>TRANSACTION LEDGER / EVIDENCE</div><h1>Transactions</h1><p className='muted'>Search and review your complete personal ledger, with source evidence preserved alongside every correction.</p></div>
   <Link className='btn' href='/merchant-memory'>Merchant memory ↗</Link>
  </div>

  {!validRange&&<p role='alert' className='status warn'>Check the filter range: the start value must not be after the end value.</p>}
  {result.error&&<p role='alert' className='status warn'>Transactions could not load. Refresh to try again.</p>}

  {!result.error&&validRange&&<>
   <section className='ledger-shell'>
    <div className='ledger-toolbar-head'><div><span className='eyebrow'>LEDGER CONTROLS</span><strong>{count} matching record{count===1?'':'s'}</strong></div><ExportControls/></div>
    <form className='ledger-filters ledger-server-filters' method='get'>
     <label className='ledger-search'><span>Search all records</span><span className='search-control'><input name='q' defaultValue={q} maxLength={200} placeholder='Merchant, narration, reference'/></span></label>
     <label><span>From</span><input type='date' name='from' defaultValue={from}/></label>
     <label><span>To</span><input type='date' name='to' defaultValue={to}/></label>
     <label><span>Flow</span><select name='flow' defaultValue={flow}><option value=''>All</option><option value='credit'>Inflow</option><option value='debit'>Outflow</option></select></label>
     <label className='amount-filter'><span>Amount</span><span><input name='min' inputMode='decimal' defaultValue={min} placeholder='Min'/><i>—</i><input name='max' inputMode='decimal' defaultValue={max} placeholder='Max'/></span></label>
     <label className='review-filter'><span>Review</span><span><input type='checkbox' name='review' value='1' defaultChecked={review}/>Needs review</span></label>
     <div className='ledger-filter-actions'><button className='btn primary' type='submit'>Apply filters</button>{filtered&&<Link className='btn' href='/transactions'>Clear</Link>}</div>
    </form>
    <div className='ledger-result-line'><span>{resultLabel}</span><span>Filters search the full ledger, not only this page.</span></div>
    <TransactionTable key={href(page)} initialRows={rows as any[]} hideFilters/>
   </section>
   <nav className='pagination' aria-label='Transaction pages'>
    <span>Page {page} of {Math.max(1,Math.ceil(count/size))}</span>
    <div>{page>1&&<Link className='btn' href={href(page-1)}>Previous</Link>}{page*size<count&&<Link className='btn' href={href(page+1)}>Next</Link>}</div>
   </nav>
  </>}
 </main>;
}
