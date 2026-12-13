'use client';
import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {formatCurrencyDecimal} from '@/lib/decimal-format';
import {createTimeoutSignal} from '@/lib/abort-signal';
import type {PendingStatementRow} from '@/lib/statement-evidence';

const MISSING_FIELD_PILLS: Record<string, string> = {
  transaction_date: 'Date missing',
  direction: 'Debit/Credit missing',
  amount: 'Amount missing',
  description: 'Description missing',
  column_roles: 'Columns need confirmation',
};

function CompleteRow({row,documentId,canComplete,modelExtracted,isGrid}:{row:PendingStatementRow;documentId:string;canComplete:boolean;modelExtracted:boolean;isGrid:boolean}){
 const router=useRouter();
 const [isRefreshing, startRefreshTransition] = useTransition();
 const fields=row.review_pending_fields;
 const [date,setDate]=useState(''),[direction,setDirection]=useState(''),[confirmColumns,setConfirmColumns]=useState(false);
 const [description,setDescription]=useState(''),[amount,setAmount]=useState('');
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 const pending = busy || isRefreshing;

 async function complete(event:React.FormEvent){
  event.preventDefault();
  if (pending) return;
  setBusy(true);setError('');
  const timeout = createTimeoutSignal(30000);
  try{
   const response=await fetch('/api/statement-review-row',{method:'POST',headers:{'Content-Type':'application/json'},signal:timeout.signal,
    body:JSON.stringify({documentId,sequence:row.statement_sequence,date:fields.includes('transaction_date')?date:null,
     direction:fields.includes('direction')?direction:null,modelExtracted,description:fields.includes('description')?description:null,amount:fields.includes('amount')?amount:null,confirmColumns,reason})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'The source row could not be completed.');
   setSaved(true);
   startRefreshTransition(() => {
    router.refresh();
   });
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not complete this row.');}finally{timeout.cleanup();setBusy(false);}
 }

 if(saved)return <p className="status" role="status">Row {row.statement_sequence} confirmed and saved.</p>;

 const missingPills = fields.map((f) => MISSING_FIELD_PILLS[f]).filter(Boolean);

 return <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
    <div>
      <h3 style={{ margin: 0 }}>Source row {row.statement_sequence}{row.source_page?(isGrid?' · Spreadsheet chunk ':' · Page ')+row.source_page:''}</h3>
      <p style={{ margin: '6px 0 0' }}>{row.merchant_raw||row.description||'Description not established'}</p>
    </div>
    {missingPills.length > 0 && (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {missingPills.map((label) => (
          <span
            key={label}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '3px 9px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              background: '#fef3c7',
              color: '#92400e',
              border: '1px solid #fde68a',
            }}
          >
            {label}
          </span>
        ))}
      </div>
    )}
  </div>
  {(row.amount !== null || row.direction || row.transaction_date || row.extraction_evidence?.printed_transaction_date) && (
    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
      {[
        row.transaction_date ? `Date: ${row.transaction_date}` : row.extraction_evidence?.printed_transaction_date ? `Printed date: ${row.extraction_evidence.printed_transaction_date}` : null,
        row.direction ? `Type: ${row.direction === 'credit' ? 'Credit' : 'Debit'}` : null,
        row.amount !== null ? `Amount: ${formatCurrencyDecimal(row.amount, row.currency)}` : null,
      ].filter(Boolean).join(' · ')}
    </p>
  )}
  {canComplete?<form onSubmit={complete} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
   <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, alignItems: 'end' }}>
    {fields.includes('transaction_date')&&(
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
        <span>Transaction date</span>
        <input type="date" min="1800-01-01" max="2200-12-31" required value={date} disabled={pending} onChange={event=>setDate(event.target.value)}/>
      </label>
    )}
    {fields.includes('direction')&&(
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
        <span>Type</span>
        <select required value={direction} disabled={pending} onChange={event=>setDirection(event.target.value)}>
          <option value="">Choose direction</option>
          <option value="debit">Money paid (Debit)</option>
          <option value="credit">Money received (Credit)</option>
        </select>
      </label>
    )}
    {modelExtracted&&fields.includes('description')&&(
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
        <span>Description</span>
        <input required maxLength={1500} value={description} disabled={pending} onChange={event=>setDescription(event.target.value)}/>
      </label>
    )}
    {modelExtracted&&fields.includes('amount')&&(
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
        <span>Amount</span>
        <input required inputMode="decimal" pattern="[0-9]{1,16}([.][0-9]{1,4})?" value={amount} disabled={pending} onChange={event=>setAmount(event.target.value)}/>
      </label>
    )}
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
      <span>Verification note</span>
      <input required minLength={10} maxLength={500} placeholder="e.g. Verified against page 4 of original PDF" value={reason} disabled={pending} onChange={event=>setReason(event.target.value)}/>
    </label>
   </div>
   {fields.includes('column_roles')&&<label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><input type="checkbox" required checked={confirmColumns} disabled={pending} onChange={event=>setConfirmColumns(event.target.checked)}/>I checked the assigned date, description and amount columns against the original.</label>}
   <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
    <button className="btn primary" disabled={pending}>{busy ? 'Saving…' : isRefreshing ? 'Updating…' : 'Confirm row'}</button>
   </div>
  </form>:<p className="muted">Ask the uploader or a workspace administrator to confirm these source fields.</p>}
  {error&&<p role="alert" className="status warn">{error}</p>}
 </article>;
}

export default function StatementEvidenceReview({documentId,rows,total,verified,canComplete,checks,expiresAt,modelExtracted=false,isGrid=false}:{
 documentId:string;rows:PendingStatementRow[];total:number;verified:number;canComplete:boolean;checks:string[];expiresAt?:string;modelExtracted?:boolean;isGrid?:boolean;
}){
 return <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
    <h2 style={{ margin: 0 }}>{total} {total===1?'row needs':'rows need'} quick verification</h2>
    <span className="pill-tag">{verified} verified · {total} pending</span>
  </div>
  <p className="muted" style={{ margin: 0 }}>
    Unclear values were left blank rather than guessed — confirm what you see in your original statement to include {total===1?'this row':'these rows'} in totals, sign-off, and exports{expiresAt?` (source available until ${expiresAt.slice(0,10)})`:''}.
  </p>
  {checks.length>0&&<ul style={{ margin: 0 }}>{checks.map(check=><li key={check}>{check}</li>)}</ul>}
  {rows.map(row=><CompleteRow key={documentId+':'+row.statement_sequence} documentId={documentId} row={row} canComplete={canComplete} modelExtracted={modelExtracted} isGrid={isGrid}/>)}
 </section>;
}
