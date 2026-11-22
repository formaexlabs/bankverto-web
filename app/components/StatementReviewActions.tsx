'use client';
import {useState} from 'react';
import posthog from 'posthog-js';
import {useRouter} from 'next/navigation';
import ConfirmAction from './ConfirmAction';

export default function StatementReviewActions({documentId,workspaceId,signedAt,periodLocked,accountLabel,start,end}:{documentId:string;workspaceId?:string;signedAt:string|null;periodLocked:boolean;accountLabel:string;start:string;end:string}){
  const router=useRouter();const [label,setLabel]=useState(accountLabel),[from,setFrom]=useState(start),[to,setTo]=useState(end),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const suffix=workspaceId?'?'+new URLSearchParams({workspaceId}):'';
  async function action(lock:boolean){
    setBusy(true);setError('');
    try{const r=await fetch('/api/review'+suffix,{method:'POST',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId,lock,reason})});const b=await r.json();if(!r.ok)throw Error(b.error);if(lock)posthog.capture('statement_review_locked',{workspace_type:workspaceId?'ca':'personal'});router.refresh();setReason('');return true;}
    catch(e){setError(e instanceof Error?e.message:'Review could not be saved.');return false;}finally{setBusy(false);}
  }
  async function scope(){
    setBusy(true);setError('');setMessage('');
    try{const r=await fetch('/api/documents/'+documentId,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountLabel:label,periodStart:from||null,periodEnd:to||null})});const b=await r.json();if(!r.ok)throw Error(b.error);setMessage('Statement account and period confirmed.');router.refresh();}
    catch(e){setError(e instanceof Error?e.message:'Statement details could not be saved.');}finally{setBusy(false);}
  }
  const locked=!!signedAt||periodLocked;
  return <details className='statement-review-actions'><summary>Statement period and sign-off{locked?' · Locked':''}</summary>
    {error&&<p role='alert' className='status warn'>{error}</p>}{message&&<p role='status'>{message}</p>}
    <form className='workflow-form' onSubmit={e=>{e.preventDefault();void scope()}}>
      {workspaceId&&<label>Account label<input maxLength={120} value={label} onChange={e=>setLabel(e.target.value)} disabled={locked||busy} placeholder='Bank name and account suffix'/></label>}
      <label>Statement from<input type='date' value={from} onChange={e=>setFrom(e.target.value)} disabled={locked||busy}/></label><label>Statement to<input type='date' value={to} min={from||undefined} onChange={e=>setTo(e.target.value)} disabled={locked||busy}/></label><button className='btn' disabled={locked||busy}>Confirm statement details</button>
    </form><p className='field-hint'>Use the dates printed on the original statement. These confirmations are recorded separately from extracted source metadata.</p>
    {periodLocked?<p>This statement belongs to a locked period. Reopen that period from the statement list before changing it.</p>:signedAt?<div className='workflow-form'><label>Reason for reopening<input minLength={5} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><button type='button' className='btn' disabled={busy||reason.trim().length<5} onClick={()=>void action(false)}>Reopen statement</button></div>:<ConfirmAction label='Sign off and lock statement' title='Finish reviewing this statement?' description='Confirm the names, categories and statement evidence. Corrections and reprocessing will require reopening this statement.' confirmLabel='Sign off and lock' error={error} busy={busy} onConfirm={()=>action(true)}/>}
  </details>;
}
