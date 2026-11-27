'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {formatCurrencyDecimal} from '@/lib/decimal-format';
import type {PendingStatementRow} from '@/lib/statement-evidence';

function CompleteRow({row,documentId,canComplete,modelExtracted,isGrid}:{row:PendingStatementRow;documentId:string;canComplete:boolean;modelExtracted:boolean;isGrid:boolean}){
 const router=useRouter();const fields=row.review_pending_fields;
 const [date,setDate]=useState(''),[direction,setDirection]=useState(''),[confirmColumns,setConfirmColumns]=useState(false);
 const [description,setDescription]=useState(''),[amount,setAmount]=useState('');
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 async function complete(event:React.FormEvent){
  event.preventDefault();setBusy(true);setError('');
  try{
   const response=await fetch('/api/statement-review-row',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
    body:JSON.stringify({documentId,sequence:row.statement_sequence,date:fields.includes('transaction_date')?date:null,
     direction:fields.includes('direction')?direction:null,modelExtracted,description:fields.includes('description')?description:null,amount:fields.includes('amount')?amount:null,confirmColumns,reason})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'The source row could not be completed.');
   setSaved(true);router.refresh();
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not complete this row.');}finally{setBusy(false)}
 }
 if(saved)return <p className="status" role="status">Source row {row.statement_sequence} completed with an audit record.</p>;
 return <article className="card"><h3>Source row {row.statement_sequence}{row.source_page?(isGrid?' · Spreadsheet chunk ':' · Page ')+row.source_page:''}</h3>
  <p>{row.merchant_raw||row.description||'Description not established'}</p><p>{row.amount===null?'Amount not established':formatCurrencyDecimal(row.amount,row.currency)} · {row.direction||'Direction not established'} · {row.transaction_date||'Year/date not established'}</p>
  {!row.transaction_date&&row.extraction_evidence?.printed_transaction_date&&<p>Printed date: {row.extraction_evidence.printed_transaction_date}</p>}
  <p className="field-hint">This row is retained for review and is excluded from totals and exports until its missing fields are confirmed.</p>
  {canComplete?<form onSubmit={complete} className="statement-resume">
   {fields.includes('transaction_date')&&<label>Date verified against your original statement<input type="date" min="1800-01-01" max="2200-12-31" required value={date} onChange={event=>setDate(event.target.value)}/></label>}
   {fields.includes('direction')&&<label>Direction verified against your original statement<select required value={direction} onChange={event=>setDirection(event.target.value)}><option value="">Choose direction</option><option value="debit">Money paid / debit</option><option value="credit">Money received / credit</option></select></label>}
   {modelExtracted&&fields.includes('description')&&<label>Description on your original statement<textarea required maxLength={1500} value={description} onChange={event=>setDescription(event.target.value)}/></label>}
   {modelExtracted&&fields.includes('amount')&&<label>Amount on your original statement<input required inputMode="decimal" pattern="[0-9]{1,16}([.][0-9]{1,4})?" value={amount} onChange={event=>setAmount(event.target.value)}/></label>}
   {fields.includes('column_roles')&&<label><input type="checkbox" required checked={confirmColumns} onChange={event=>setConfirmColumns(event.target.checked)}/>I checked the assigned date, description and amount columns against the original.</label>}
   <label>Reason for source confirmation<input required minLength={10} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)}/></label>
   <button className="btn" disabled={busy}>{busy?'Checking…':'Confirm source fields'}</button>
  </form>:<p className="muted">Ask the uploader or a workspace administrator to confirm these source fields.</p>}
  {error&&<p role="alert" className="status warn">{error}</p>}
 </article>;
}

export default function StatementEvidenceReview({documentId,rows,total,verified,canComplete,checks,expiresAt,modelExtracted=false,isGrid=false}:{
 documentId:string;rows:PendingStatementRow[];total:number;verified:number;canComplete:boolean;checks:string[];expiresAt?:string;modelExtracted?:boolean;isGrid?:boolean;
}){
 return <section className="card"><h2>Processed — source evidence needs review</h2>
  <p>{verified} parsed transaction{verified===1?'':'s'} remain available. {total} source row{total===1?'':'s'} need confirmation. No year, direction or financial value was guessed.</p>
  {checks.length>0&&<ul>{checks.map(check=><li key={check}>{check}</li>)}</ul>}
  <p className="field-hint">{modelExtracted?'Only unresolved fields can be entered. Existing amounts, dates and source values cannot be edited.':'Amounts and balances cannot be edited here.'} Confirm only what you can verify from your original. Sign-off stays blocked while source rows are unresolved.</p>
  {expiresAt&&<p className="field-hint">The original is available for review until {expiresAt.slice(0,10)}, unless a retention hold applies. Retained review rows remain available after source removal.</p>}
  {rows.map(row=><CompleteRow key={documentId+':'+row.statement_sequence} documentId={documentId} row={row} canComplete={canComplete} modelExtracted={modelExtracted} isGrid={isGrid}/>)}
 </section>;
}
