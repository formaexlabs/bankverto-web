'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {formatCurrencyDecimal} from '@/lib/decimal-format';
import type {PendingStatementRow} from '@/lib/statement-evidence';

function CompleteRow({row,documentId,canComplete,evidenceConflict}:{row:PendingStatementRow;documentId:string;canComplete:boolean;evidenceConflict:boolean}){
 const router=useRouter();const fields=row.review_pending_fields;
 const correction=row.extraction_evidence?.corrections?.amount;
 const reasonText=row.review_reason==='ocr_row_unverified'
  ?'OCR could not verify part of this row. Check the original statement before confirming.'
  :row.review_reason==='unverified_balance_transition'
   ?'This row could not be reconciled with the surrounding balances.'
   :null;
 const [date,setDate]=useState(''),[direction,setDirection]=useState(''),[confirmColumns,setConfirmColumns]=useState(false);
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 async function complete(event:React.FormEvent){
  event.preventDefault();setBusy(true);setError('');
  try{
   const response=await fetch('/api/statement-review-row',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
    body:JSON.stringify({documentId,sequence:row.statement_sequence,date:fields.includes('transaction_date')?date:null,
     direction:fields.includes('direction')?direction:null,confirmColumns,reason})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'The source row could not be completed.');
   setSaved(true);router.refresh();
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not complete this row.');}finally{setBusy(false)}
 }
 if(saved)return <p className="status" role="status">Source row {row.statement_sequence} completed with an audit record.</p>;
 return <article className="card"><h3>Source row {row.statement_sequence}{row.source_page?' · Page '+row.source_page:''}</h3>
  <p>{row.merchant_raw||row.description}</p><p>{formatCurrencyDecimal(row.amount,row.currency)} · {row.direction||'Direction not established'} · {row.transaction_date||'Year/date not established'}</p>
  {!row.transaction_date&&row.extraction_evidence?.printed_transaction_date&&<p>Printed date: {row.extraction_evidence.printed_transaction_date}</p>}
  {correction&&<p className="status warn">OCR read {formatCurrencyDecimal(correction.ocr_reading,row.currency)}. The adjacent balances imply {formatCurrencyDecimal(row.amount,row.currency)}. Confirm the amount against your original.</p>}
  {reasonText&&<p className="field-hint">{reasonText}</p>}
  <p className="field-hint">This row is retained for review and is excluded from totals and exports until its missing fields are confirmed.</p>
  {canComplete?<form onSubmit={complete} className="statement-resume">
   {fields.includes('transaction_date')&&<label>Date verified against your original statement<input type="date" min="1800-01-01" max="2200-12-31" required value={date} onChange={event=>setDate(event.target.value)}/></label>}
   {fields.includes('direction')&&<label>Direction verified against your original statement<select required value={direction} onChange={event=>setDirection(event.target.value)}><option value="">Choose direction</option><option value="debit">Money paid / debit</option><option value="credit">Money received / credit</option></select></label>}
   {fields.includes('column_roles')&&<label><input type="checkbox" required checked={confirmColumns} onChange={event=>setConfirmColumns(event.target.checked)}/>I checked the assigned date, description and amount columns against the original.</label>}
   <label>Reason for source confirmation<input required minLength={10} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)}/></label>
   <button className="btn" disabled={busy}>{busy?'Checking…':'Confirm source fields'}</button>
  </form>:!evidenceConflict&&<p className="muted">Ask the uploader or a workspace administrator to confirm these source fields.</p>}
  {error&&<p role="alert" className="status warn">{error}</p>}
 </article>;
}

export default function StatementEvidenceReview({documentId,rows,total,verified,canComplete,checks,expiresAt,evidenceConflict=false}:{
 documentId:string;rows:PendingStatementRow[];total:number;verified:number;canComplete:boolean;checks:string[];expiresAt?:string;evidenceConflict?:boolean;
}){
 return <section className="card"><h2>Processed — source evidence needs review</h2>
  <p>{verified} parsed transaction{verified===1?'':'s'} remain available. {total} source row{total===1?'':'s'} need confirmation.</p>
  {evidenceConflict&&<p role="alert" className="status warn">The recovered rows disagree with the printed balances or totals. Check the original statement and reprocess the file before posting these rows.</p>}
  {checks.length>0&&<ul>{checks.map(check=><li key={check}>{check}</li>)}</ul>}
  <p className="field-hint">Amounts and balances cannot be edited here. Confirm only what you can verify from your original. Sign-off stays blocked while source rows are unresolved.</p>
  {expiresAt&&<p className="field-hint">The original is available for review until {expiresAt.slice(0,10)}, unless a retention hold applies. Retained review rows remain available after source removal.</p>}
  {rows.map(row=><CompleteRow key={documentId+':'+row.statement_sequence} documentId={documentId} row={row} canComplete={canComplete&&!evidenceConflict} evidenceConflict={evidenceConflict}/>)}
 </section>;
}
