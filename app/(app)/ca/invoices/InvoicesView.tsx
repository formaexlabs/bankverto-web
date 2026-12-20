"use client";
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import CAWorkspaceSwitcher from '../CAWorkspaceSwitcher';
import Link from '../CAWorkspaceLink';
import {formatDecimal,sumDecimals} from '@/lib/decimal-format';
import {formatDate} from '@/lib/display-date';
import {invoiceAgingStatus,localCalendarDay,type InvoiceAgingStatus} from '@/lib/ca-invoice-aging';
import {FormEvent,useCallback,useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import './invoices.css';

type Client={id:string;name:string};
type Invoice={
 id:string;client_id:string;invoice_number:string;counterparty:string;
 invoice_date:string;due_date:string|null;amount:string;outstanding_amount:string;currency:string;
 direction:'receivable'|'payable';created_at:string;
};
type Transaction={transaction_date:string;merchant_name:string|null;description:string|null;amount:string;currency:string;direction:string};
type Match={invoice_id:string;transaction_id:string;matched_at:string;allocation_amount:string;transactions:Transaction|Transaction[]|null};
type Candidate={transaction_id:string;transaction_date:string;amount:string;available_amount:string;invoice_outstanding:string;currency:string;direction:string;counterparty:string;document_id:string};
type Summary={registered:number;matched:number;overdue:number;due_soon:number;unmatched:number;outstanding?:Array<{currency:string;direction:string;count:number;amount:string}>};
type InvoicePayload={invoices?:Invoice[];clients?:Client[];matches?:Match[];total?:number;page_size?:number;summary?:Summary;error?:string};
const note='Manually entered invoice details only. Allocations confirm a manager-reviewed share of a payment for the same client, currency and direction. It does not verify an invoice PDF, taxes or settlement authenticity.';
const amount=(value:string,currency:string)=>currency+' '+formatDecimal(value);
const initial={clientId:'',invoiceNumber:'',counterparty:'',invoiceDate:'',dueDate:'',amount:'',currency:'INR',direction:'receivable' as 'receivable'|'payable'};

export default function CAInvoices(){const query=useSearchParams().toString();return <CAInvoiceRegister key={query} query={query}/>;}
function CAInvoiceRegister({query}:{query:string}){
 const suffix=query?'?'+query:'';
 const [invoices,setInvoices]=useState<Invoice[]>([]);
 const [clients,setClients]=useState<Client[]>([]);
 const [matches,setMatches]=useState<Match[]>([]);
 const [selectedId,setSelectedId]=useState('');
 const [candidates,setCandidates]=useState<Candidate[]>([]);
 const [loading,setLoading]=useState(true),[candidateLoading,setCandidateLoading]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[ready,setReady]=useState(false);
 const request=useRef<AbortController|null>(null);
 const [candidateError,setCandidateError]=useState(''),[candidateRetryKey,setCandidateRetryKey]=useState(0);
 const [candidateOffset,setCandidateOffset]=useState(0),[hasMoreCandidates,setHasMoreCandidates]=useState(false);
 const [allocationValues,setAllocationValues]=useState<Record<string,string>>({});
 const [form,setForm]=useState({...initial,clientId:new URLSearchParams(query).get("clientId")||""});
 const [showCreate,setShowCreate]=useState(false),[deleteId,setDeleteId]=useState('');
 const [agingFilter,setAgingFilter]=useState<'all'|InvoiceAgingStatus>('all');
 const [invoiceSearch,setInvoiceSearch]=useState(''),[appliedSearch,setAppliedSearch]=useState('');
 const [dateFrom,setDateFrom]=useState(''),[dateTo,setDateTo]=useState(''),[page,setPage]=useState(1);
 const [serverTotal,setServerTotal]=useState(0),[pageSize,setPageSize]=useState(50),[summary,setSummary]=useState<Summary>({registered:0,matched:0,overdue:0,due_soon:0,unmatched:0});
 const changeFilter=(patch:{status?:'all'|InvoiceAgingStatus;search?:string;from?:string;to?:string;page?:number})=>{
  setLoading(true);setDeleteId('');
  if(patch.status!==undefined)setAgingFilter(patch.status);
  if(patch.search!==undefined)setAppliedSearch(patch.search);
  if(patch.from!==undefined)setDateFrom(patch.from);
  if(patch.to!==undefined)setDateTo(patch.to);
  setPage(patch.page??1);
 };
 const today=localCalendarDay(new Date());
 const matchedIds=new Set(invoices.filter(i=>sumDecimals([i.outstanding_amount])==='0').map(i=>i.id));
 const statusOf=(invoice:Invoice)=>invoiceAgingStatus(invoice,matchedIds,today);
 const visibleInvoices=invoices;
 const current=visibleInvoices.find(x=>x.id===selectedId)||null;
 const linked=matches.filter(x=>x.invoice_id===selectedId);
 const hasMatch=matchedIds.has(selectedId);
 const clientName=(id:string)=>clients.find(x=>x.id===id)?.name||'Client';

 const loadData=useCallback(()=>{
const controller=new AbortController();request.current?.abort();request.current=controller;
const params=new URLSearchParams(query);params.set('page',String(page));params.set('today',localCalendarDay(new Date()));if(agingFilter!=='all')params.set('status',agingFilter);if(appliedSearch)params.set('counterparty',appliedSearch);if(dateFrom)params.set('from',dateFrom);if(dateTo)params.set('to',dateTo);
return fetch('/api/ca/invoices?'+params.toString(),{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])}).then(async (res)=>{
const data=await res.json().catch(()=>({})) as InvoicePayload;
if(controller.signal.aborted)return;
if(!res.ok)throw Error(data.error||'Invoice register is unavailable.');
if(!Array.isArray(data.invoices)||!Array.isArray(data.clients)||!Array.isArray(data.matches)||typeof data.total!=='number'||!data.summary)throw Error('Invoice register response is incomplete. Retry.');
const next=data.invoices;
setReady(true);
setInvoices(next);
setClients(data.clients||[]);
setMatches(data.matches||[]);setServerTotal(data.total);setPageSize(data.page_size||50);setSummary(data.summary);
setSelectedId(previous=>next.some(x=>x.id===previous)?previous:next[0]?.id||'');
}).catch(e=>{if(!controller.signal.aborted){setReady(false);setError(e instanceof Error?e.message:'Could not load invoice register.')}}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});},[query,page,agingFilter,appliedSearch,dateFrom,dateTo]);
 const load=(...args:Parameters<typeof loadData>)=>{setReady(false);setLoading(true);setError('');return loadData(...args)};
 useEffect(()=>{void loadData();return()=>request.current?.abort()},[loadData]);

 const candidateKey=JSON.stringify([selectedId,hasMatch,linked.length]);
 const [renderedCandidate,setRenderedCandidate]=useState(candidateKey);
 if(renderedCandidate!==candidateKey){setRenderedCandidate(candidateKey);setCandidates([]);setCandidateOffset(0);setAllocationValues({});setCandidateLoading(Boolean(selectedId&&!hasMatch));}
 const fetchKey=JSON.stringify([candidateKey,query,candidateRetryKey,candidateOffset]);
 const [renderedFetch,setRenderedFetch]=useState(fetchKey);
 if(renderedFetch!==fetchKey){setRenderedFetch(fetchKey);setCandidateError('');setCandidateLoading(Boolean(selectedId&&!hasMatch));}
 useEffect(()=>{
  if(!selectedId||hasMatch)return;
  let active=true;
  const controller=new AbortController();
  const params=new URLSearchParams(query);
  params.set('invoiceId',selectedId);params.set('offset',String(candidateOffset));
  void fetch('/api/ca/invoices/candidates?'+params,{cache:'no-store',signal:controller.signal})
   .then(async res=>{
    const data=await res.json().catch(()=>({})) as {candidates?:Candidate[];error?:string;hasMore?:boolean};
    if(!res.ok)throw Error(data.error||'Could not load statement candidates.');
    if(!Array.isArray(data.candidates))throw Error('Statement candidate response was incomplete.');
    if(active){setCandidates(data.candidates);setHasMoreCandidates(data.hasMore===true);}
   }).catch(e=>{if(active){setCandidates([]);setCandidateError(e instanceof Error?e.message:'Could not load statement candidates.')}})
   .finally(()=>{if(active)setCandidateLoading(false)});
  return ()=>{active=false;controller.abort()};
 },[selectedId,hasMatch,query,candidateRetryKey,candidateOffset,linked.length]);

 async function createInvoice(event:FormEvent){
  event.preventDefault();if(busy||!ready)return;
  setBusy(true);setError('');setMessage('');
  try{
   const url='/api/ca/invoices'+suffix;
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...form,dueDate:form.dueDate||null})});
   const data=await response.json().catch(()=>({})) as {invoiceId?:string;error?:string};
   if(!response.ok)throw Error(data.error||'Could not register invoice.');
   setAgingFilter('all');setInvoiceSearch('');setSelectedId(data.invoiceId||'');setForm(initial);setShowCreate(false);
   setMessage('Invoice registered. Select a statement payment and confirm an allocation.');
   await load();
  }catch(e){setError(e instanceof Error?e.message:'Could not register invoice.')}
  finally{setBusy(false)}
 }
 async function changeMatch(action:'match'|'unmatch',transactionId:string,allocationAmount?:string){
  if(!current||busy||!ready)return;
  setBusy(true);setError('');setMessage('');
  try{
   const res=await fetch('/api/ca/invoices/match'+suffix,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,invoiceId:current.id,transactionId,amount:allocationAmount})
   });
   const data=await res.json().catch(()=>({})) as {error?:string};
   if(!res.ok)throw Error(data.error||'Could not update match.');
   setMessage(action==='match'?'Payment allocation saved with audit trail.':'Payment allocation removed and audit trail retained.');
   await load();
  }catch(e){setError(e instanceof Error?e.message:'Could not update match.')}
  finally{setBusy(false)}
 }
 async function deleteInvoice(){
  if(!current||deleteId!==current.id||busy||!ready)return;
  setBusy(true);setError('');setMessage('');
  try{
   const params=new URLSearchParams(query);params.set('invoiceId',current.id);
   const response=await fetch('/api/ca/invoices?'+params,{method:'DELETE'});
   const data=await response.json().catch(()=>({})) as {error?:string};
   if(!response.ok)throw Error(data.error||'Could not delete invoice.');
   setDeleteId('');setMessage('Invoice removed; the deletion was audited.');await load();
  }catch(e){setError(e instanceof Error?e.message:'Could not delete invoice.')}
  finally{setBusy(false)}
 }
 if(!ready)return <main className={"page ca-page ca-invoices-page "+styles.desk}><PageHeader iconKey="invoices" className={styles.header}><div><h1>Invoice matching</h1><p className="muted">Review manually registered invoices and available statement payments.</p></div><CAWorkspaceSwitcher/></PageHeader>{loading?<section className="card" role="status">Loading practice invoices…</section>:<section className="card" role="alert"><h2>Invoice register unavailable</h2><p className="muted">{error||'The practice invoice list, client directory and matches could not be verified.'} Your saved invoices have not been changed.</p><button className="btn" type="button" onClick={()=>void load()}>Retry loading invoices</button></section>}</main>;
 const total=summary.registered, matched=summary.matched;
 const overdue=summary.overdue;
 const dueSoon=summary.due_soon;
 const firstShown=serverTotal===0?0:(page-1)*pageSize+1,lastShown=Math.min(serverTotal,(page-1)*pageSize+invoices.length);
 const lastPage=Math.max(1,Math.ceil(serverTotal/pageSize));
 return <main className={"page ca-page ca-invoices-page "+styles.desk}>
  
  <PageHeader iconKey="invoices" className={styles.header}>
   <div><h1>Invoice matching</h1><p className="muted">Match manually entered invoices to individual bank transactions, then review the evidence.</p></div>
   <div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/books?tab=reconciliation">Reconciliation</Link><Link className="btn" href="/ca/clients">Clients</Link></div>
  </PageHeader>
  <p className="ca-invoices-disclosure">{note}</p>
  {error&&<div className="status warn" role="alert">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>}
  {message&&<div className="status ok" role="status">{message}</div>}
  <section className="ca-invoices-stats" aria-label="Invoice register summary">
   <div><span>Registered</span><strong>{total}</strong><small>Entered invoices</small></div>
   <div><span>Matched</span><strong>{matched}</strong><small>Fully allocated</small></div>
   <div><span>Overdue</span><strong>{overdue}</strong><small>Unmatched past due date</small></div>
   <div><span>Due in 7 days</span><strong>{dueSoon}</strong><small>Unmatched, due soon</small></div>
   {(summary.outstanding||[]).length>0&&<div><span>Outstanding</span><strong>{(summary.outstanding||[]).slice(0,3).map(o=>o.currency+' '+formatDecimal(o.amount)+' '+(o.direction==='receivable'?'to receive':'to pay')).join(' · ')}</strong><small>Across the whole register</small></div>}
  </section>
  <div className="ca-invoices-toolbar"><div><h2>Invoice register</h2><p className="muted">Counts and totals are calculated for the whole register. Invoices load {pageSize} at a time.</p></div><button className="btn primary" type="button" onClick={()=>setShowCreate(v=>!v)} aria-expanded={showCreate} aria-controls="invoice-create-form">{showCreate?'Close form':'Add invoice'}</button></div>
  <div className={styles.invoiceFilterPanel}><div className="ca-invoices-aging-filters" role="group" aria-label="Invoice follow-up queues">
   {([['all','All invoices',total],['overdue','Overdue',overdue],['due_soon','Due in 7 days',dueSoon],['unmatched','Other unmatched',summary.unmatched],['matched','Matched',matched]] as const).map(([key,label,count])=>
    <button key={key} type="button" aria-pressed={agingFilter===key} disabled={busy} className={agingFilter===key?'active':''} onClick={()=>changeFilter({status:key})}>{label}<span>{count}</span></button>)}
  </div>
  <p className="muted ca-invoices-aging-note">Follow-up status is based on due dates and confirmed matches. No client messages are sent.</p></div>
  {showCreate&&<form id="invoice-create-form" className="card ca-invoices-create" onSubmit={createInvoice} aria-busy={busy}>
   <div><h3>Register an invoice</h3><p className="muted">Enter invoice details you are authorized to handle. Invoice PDFs are not imported or verified; keep the original invoice in your records. Partial payments and multiple invoices per payment are supported.</p></div>
   <div className="ca-invoices-fields">
    <label>Client<select value={form.clientId} required onChange={e=>setForm(p=>({...p,clientId:e.target.value}))}><option value="">Select client</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label>Invoice number<input required maxLength={100} value={form.invoiceNumber} onChange={e=>setForm(p=>({...p,invoiceNumber:e.target.value}))} placeholder="INV-2026-001"/></label>
    <label>Counterparty<input required maxLength={180} value={form.counterparty} onChange={e=>setForm(p=>({...p,counterparty:e.target.value}))} placeholder="Printed supplier or customer"/></label>
    <label>Invoice date<input required type="date" value={form.invoiceDate} onChange={e=>setForm(p=>({...p,invoiceDate:e.target.value}))}/></label>
    <label>Due date <span className="muted">(optional)</span><input type="date" min={form.invoiceDate||undefined} value={form.dueDate} onChange={e=>setForm(p=>({...p,dueDate:e.target.value}))}/></label>
    <label>Invoice amount<input required inputMode="decimal" type="text" pattern="[0-9]+(\.[0-9]{1,4})?" value={form.amount} onChange={e=>setForm(p=>({...p,amount:e.target.value}))} placeholder="1250.00"/></label>
    <label>Currency (ISO)<input required maxLength={3} pattern="[A-Z]{3}" value={form.currency} onChange={e=>setForm(p=>({...p,currency:e.target.value.toUpperCase()}))} placeholder="INR"/></label>
    <label>Statement direction<select value={form.direction} onChange={e=>setForm(p=>({...p,direction:e.target.value as 'receivable'|'payable'}))}><option value="receivable">Receivable — incoming credit</option><option value="payable">Payable — outgoing debit</option></select></label>
   </div><div className="section-actions"><button className="btn primary" disabled={busy||loading||clients.length===0}>{busy?'Saving…':'Register invoice'}</button><button className="btn" type="button" onClick={()=>setShowCreate(false)}>Cancel</button></div>
  </form>}
  <form className="invoice-register-search" onSubmit={e=>{e.preventDefault();changeFilter({search:invoiceSearch.trim()})}}><label>Counterparty or invoice number<input type="search" value={invoiceSearch} disabled={busy} onChange={e=>setInvoiceSearch(e.target.value)} placeholder="Search the whole register" maxLength={120}/></label><label>From<input type="date" value={dateFrom} disabled={busy} onChange={e=>changeFilter({from:e.target.value})}/></label><label>To<input type="date" value={dateTo} disabled={busy} onChange={e=>changeFilter({to:e.target.value})}/></label><button className="btn small" type="submit" disabled={busy}>Search</button>{(appliedSearch||dateFrom||dateTo)&&<button className="btn small" type="button" onClick={()=>{setInvoiceSearch('');changeFilter({search:'',from:'',to:''})}}>Clear</button>}<p role="status">Invoices {firstShown}–{lastShown} of {serverTotal}</p></form>
  <section className={"ca-invoices-workspace "+styles.invoiceDesk} aria-busy={loading}>
   <aside className="ca-invoices-list" aria-label="Registered invoices"><div className={styles.registerHeading}><h3>Invoices</h3><span>{visibleInvoices.length} shown</span></div>
    {loading?<p className="muted" role="status">Loading invoices…</p>:invoices.length===0?
     <div className="empty-state"><h3>No invoices registered</h3><p>Register an invoice to begin manual matching.</p></div>:
     visibleInvoices.length===0?<div className="empty-state"><h3>{appliedSearch?'No matching invoices':'Queue is clear'}</h3><p>{appliedSearch?'Try another search or clear the search.':'No invoices match this follow-up filter.'}</p>{appliedSearch&&<button type="button" className="btn small" onClick={()=>{setInvoiceSearch('');changeFilter({search:''})}}>Clear search</button>}</div>:
     visibleInvoices.map(item=><button type="button" key={item.id} className={selectedId===item.id?'active':''} aria-pressed={selectedId===item.id} disabled={busy} onClick={()=>{setSelectedId(item.id);setDeleteId('');setError('')}}><span><strong>{item.invoice_number}</strong><small>{clientName(item.client_id)} · {item.counterparty}</small><small>{formatDate(item.invoice_date)} · {statusOf(item)==='overdue'?'Overdue':statusOf(item)==='due_soon'?'Due soon':statusOf(item)==='matched'?'Matched':'Unmatched'}</small></span><span className="ca-invoices-list-money"><strong>{amount(item.amount,item.currency)}</strong><small>{matchedIds.has(item.id)?'Fully allocated':matches.some(m=>m.invoice_id===item.id)?'Partially allocated':'To review'}</small></span></button>)
    }
    {serverTotal>pageSize&&<nav className="ca-invoices-pager" aria-label="Invoice pages"><button type="button" className="btn small" disabled={busy||loading||page<=1} onClick={()=>changeFilter({page:page-1})}>Previous</button><span>Page {page} of {lastPage}</span><button type="button" className="btn small" disabled={busy||loading||page>=lastPage} onClick={()=>changeFilter({page:page+1})}>Next</button></nav>}
   </aside>
   <article className="card ca-invoices-detail"><div className={styles.registerHeading}><h3>Matching evidence</h3><span>Manual confirmation</span></div>
    {!current?<div className="empty-state"><h3>Select an invoice</h3><p>Choose a registered invoice to view matching statement candidates.</p></div>:<>
     <div className="ca-invoices-detail-header"><div><span className="eyebrow">{clientName(current.client_id)}</span><h2>{current.invoice_number}</h2><p className="muted">{current.counterparty}</p></div><span className="ca-invoices-status">{hasMatch?'Fully allocated':linked.length?'Partially allocated':'Awaiting payment'}</span></div>
     <dl className="ca-invoices-facts"><div><dt>Amount</dt><dd>{amount(current.amount,current.currency)}</dd></div><div><dt>Outstanding</dt><dd>{amount(current.outstanding_amount,current.currency)}</dd></div><div><dt>Statement direction</dt><dd>{current.direction==='receivable'?'Incoming credit':'Outgoing debit'}</dd></div><div><dt>Issued</dt><dd>{formatDate(current.invoice_date)}</dd></div><div><dt>Due</dt><dd>{current.due_date?formatDate(current.due_date):'Not specified'}</dd></div></dl>
     {linked.length>0&&<section className="ca-invoices-matched"><div><h3>Confirmed payment allocations</h3><p className="muted">Manager-confirmed associations, not independently verified settlements.</p></div>
      {linked.map(m=>{const tx=Array.isArray(m.transactions)?m.transactions[0]:m.transactions;return <div key={m.transaction_id}><strong>{tx?.merchant_name||tx?.description||'Statement transaction'}</strong><p>{tx?.transaction_date?formatDate(tx.transaction_date):'—'} · Allocated {amount(m.allocation_amount,current.currency)}</p><button className="btn" type="button" disabled={busy} onClick={()=>void changeMatch('unmatch',m.transaction_id)}>Remove allocation</button></div>})}</section>}
     {!hasMatch&&<section className="ca-invoices-candidates"><h3>Available statement payments</h3><p className="muted">Choose a payment and enter the exact share to allocate. A payment can be shared across invoices for this client; existing allocations remain protected.</p>
      {candidateLoading?<p role="status" className="muted">Checking transactions…</p>:candidateError?<div className="status warn" role="alert">{candidateError} <button className="btn small" type="button" onClick={()=>{setCandidateLoading(true);setCandidateRetryKey(v=>v+1)}}>Retry payments</button></div>:candidates.length===0?<p className="muted ca-invoices-no-match">No available payments found on this page.</p>:<ul>{candidates.map(tx=>{const input=allocationValues[tx.transaction_id]??(sumDecimals([tx.available_amount,'-'+tx.invoice_outstanding]).startsWith('-')?tx.available_amount:tx.invoice_outstanding);return <li key={tx.transaction_id}><div><strong>{tx.counterparty||'Unidentified counterparty'}</strong><small>{formatDate(tx.transaction_date)} · {tx.direction} · {amount(tx.amount,tx.currency)} · Available {amount(tx.available_amount,tx.currency)}</small></div><form onSubmit={e=>{e.preventDefault();void changeMatch('match',tx.transaction_id,input)}}><label>Allocate<input required inputMode="decimal" type="text" pattern="[0-9]{1,16}(\.[0-9]{1,4})?" value={input} onChange={e=>setAllocationValues(v=>({...v,[tx.transaction_id]:e.target.value}))}/></label><button className="btn primary small" type="submit" disabled={busy}>{busy?'Updating…':'Confirm allocation'}</button></form></li>})}</ul>}
      <div className="section-actions"><button type="button" className="btn small" disabled={busy||candidateLoading||candidateOffset===0} onClick={()=>setCandidateOffset(n=>Math.max(0,n-50))}>Previous</button><button type="button" className="btn small" disabled={busy||candidateLoading||!hasMoreCandidates} onClick={()=>setCandidateOffset(n=>n+50)}>Next</button></div></section>}
     <div className="ca-invoices-delete"><span className="muted">Remove a mistaken manual invoice</span>{deleteId===current.id?<div className="section-actions"><button className="btn" type="button" onClick={()=>setDeleteId('')}>Cancel</button><button className="btn" type="button" disabled={busy||linked.length>0} onClick={()=>void deleteInvoice()}>{busy?'Deleting…':'Confirm delete'}</button></div>:<button className="btn" type="button" disabled={busy||linked.length>0} onClick={()=>setDeleteId(current.id)}>Delete invoice</button>}</div>
    </>}
   </article>
  </section>
 </main>;
}
