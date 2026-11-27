'use client';
import {useEffect,useState} from 'react';
import {formatCurrencyDecimal,sumDecimals} from '@/lib/decimal-format';

type Allocation={label:string;amount:string;ledger_account:string|null};
type Candidate={id:string;transaction_date:string;merchant_name:string|null;merchant_raw:string|null;amount:string;documents:{original_filename:string}};
type Link={id:string;kind:string;debit_id:string;credit_id:string};
export default function TransactionAccounting({id,amount,currency,workspaceId}:{id:string;amount:string;currency:string;workspaceId?:string}){
  const [open,setOpen]=useState(false),[kind,setKind]=useState('transfer'),[candidates,setCandidates]=useState<Candidate[]>([]),[links,setLinks]=useState<Link[]>([]),[allocations,setAllocations]=useState<Allocation[]>([]),[counterpart,setCounterpart]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[refresh,setRefresh]=useState(0),[truncated,setTruncated]=useState(false);
  const [canClassify,setCanClassify]=useState(false),[recurring,setRecurring]=useState(false),[subscription,setSubscription]=useState(false);
  const suffix=workspaceId?'?'+new URLSearchParams({workspaceId,kind}):'?kind='+kind;
  const requestKey=JSON.stringify([open,id,suffix,refresh]);
  const [renderedRequest,setRenderedRequest]=useState(requestKey);
  if(renderedRequest!==requestKey){setRenderedRequest(requestKey);setBusy(open);setError('');setCandidates([]);setLinks([]);setAllocations([]);setCounterpart('');}
  useEffect(()=>{
    if(!open)return;const controller=new AbortController();
    fetch('/api/transactions/'+id+'/accounting'+suffix,{signal:controller.signal,cache:'no-store'}).then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error||'Could not load accounting details.');setCanClassify(b.canClassifyRecurring===true);setRecurring(b.recurring===true);setSubscription(b.subscription===true);setCandidates(b.candidates||[]);setLinks(b.links||[]);setAllocations(b.allocations||[]);setTruncated(b.truncated===true);setCounterpart('')}).catch(e=>{if(!controller.signal.aborted)setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setBusy(false)});
    return()=>controller.abort();
  },[open,id,suffix,refresh]);
  async function save(body:Record<string,unknown>){
    setBusy(true);setError('');setMessage('');
    try{const r=await fetch('/api/transactions/'+id+'/accounting'+suffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const b=await r.json();if(!r.ok)throw Error(b.error);setMessage('Accounting details saved. Refresh reports to see the updated totals.');setRefresh(n=>n+1);}
    catch(e){setError(e instanceof Error?e.message:'Could not save accounting details.');}finally{setBusy(false);}
  }
  let splitTotal:string|null=null;
  try{splitTotal=sumDecimals(allocations.map(a=>a.amount));}catch{}
  const change=(i:number,key:keyof Allocation,value:string)=>setAllocations(current=>current.map((a,n)=>n===i?{...a,[key]:value}:a));
  return <details className='transaction-accounting' open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>Match or split</summary>
    {open&&<div className='transaction-accounting-body'>
      {busy&&<p role='status'>Loading or saving…</p>}{canClassify&&<section><h3>Recurring payment</h3><label><input type='checkbox' checked={recurring} onChange={e=>{setRecurring(e.target.checked);if(!e.target.checked)setSubscription(false)}}/>Recurring debit</label><label><input type='checkbox' checked={subscription} onChange={e=>{setSubscription(e.target.checked);if(e.target.checked)setRecurring(true)}}/>Subscription</label><button type='button' className='btn small' disabled={busy} onClick={()=>void save({recurring,subscription})}>Save recurring classification</button></section>}{error&&<p role='alert' className='status warn'>{error} <button type='button' className='btn small' disabled={busy} onClick={()=>setRefresh(n=>n+1)}>Reload details</button></p>}{message&&<p role='status'>{message}</p>}
      <h4>Match another transaction</h4><p className='field-hint'>These are possible matches. Confirm them against the source; amounts and dates alone do not establish a relationship.</p>
      {links.length?links.map(l=><p key={l.id}>Confirmed {l.kind.replaceAll('_',' ')} <button type='button' className='btn small' disabled={busy} onClick={()=>void save({removeLinkId:l.id})}>Remove link</button></p>):<>
        <label>Relationship<select value={kind} disabled={busy} onChange={e=>setKind(e.target.value)}><option value='transfer'>Transfer between own accounts</option><option value='card_settlement'>Credit-card repayment</option><option value='refund'>Refund of a purchase</option></select></label>
        <label>Matching transaction<select value={counterpart} disabled={busy} onChange={e=>setCounterpart(e.target.value)}><option value=''>Choose a transaction</option>{candidates.map(c=><option key={c.id} value={c.id}>{c.transaction_date} · {c.merchant_name||c.merchant_raw} · {c.amount} · {c.documents?.original_filename}</option>)}</select></label>
        {!busy&&!candidates.length&&<p className='field-hint'>No matching rows in this date range. Transfers use seven days; refunds use up to one year.</p>}{truncated&&<p className='field-hint'>Showing the first 40 candidates.</p>}
        <button type='button' className='btn small' disabled={busy||!counterpart} onClick={()=>void save({counterpartId:counterpart,kind})}>Confirm match</button>
      </>}
      <h4>Split this transaction</h4><p>{formatCurrencyDecimal(amount,currency)} original amount</p>
      {allocations.map((a,i)=><div className='allocation-fields' key={i}><label>Allocation {i+1}<input maxLength={160} value={a.label} onChange={e=>change(i,'label',e.target.value)} disabled={busy}/></label><label>Amount<input inputMode='decimal' value={a.amount} onChange={e=>change(i,'amount',e.target.value)} disabled={busy}/></label>{workspaceId&&<label>Ledger account<input maxLength={160} value={a.ledger_account||''} onChange={e=>change(i,'ledger_account',e.target.value)} disabled={busy}/></label>}<button type='button' className='btn small' disabled={busy} onClick={()=>setAllocations(current=>current.filter((_,n)=>n!==i))}>Remove allocation</button></div>)}
      <div className='allocation-actions'><button type='button' className='btn small' disabled={busy||allocations.length>=30} onClick={()=>setAllocations(current=>current.length? [...current,{label:'',amount:'',ledger_account:null}]:[{label:'',amount:'',ledger_account:null},{label:'',amount:'',ledger_account:null}])}>Add allocation</button>{allocations.length>0&&<><span>{splitTotal!==null?'Allocated '+formatCurrencyDecimal(splitTotal,currency):'Enter valid amounts'}</span><button type='button' className='btn small primary' disabled={busy||allocations.length<2||splitTotal===null||sumDecimals([splitTotal])!==sumDecimals([amount])||allocations.some(a=>!a.label.trim())} onClick={()=>void save({allocations:allocations.map(a=>({...a,ledger_account:a.ledger_account?.trim()||null}))})}>Save split</button></>}{allocations.length>0&&<button type='button' className='btn small quiet' disabled={busy} onClick={()=>void save({allocations:[]})}>Clear saved split</button>}</div>
    </div>}
  </details>;
}
