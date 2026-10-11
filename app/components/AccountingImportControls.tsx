'use client';
import {useState} from 'react';

type Statement={id:string;original_filename:string;status:string};
export default function AccountingImportControls({workspaceId,clientId,statements}:{
 workspaceId:string;clientId:string;statements:Statement[]
}){
 const [selected,setSelected]=useState(''),[provider,setProvider]=useState<'quickbooks'|'xero'>('xero');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const available=statements.filter(x=>x.status==='completed');
 async function download(){
  if(!selected||busy)return;setBusy(true);setError('');setMessage('');
  try{
   const query=new URLSearchParams({workspaceId,clientId,documentId:selected,provider});
   const response=await fetch('/api/export/accounting-import?'+query.toString(),{cache:'no-store',signal:AbortSignal.timeout(60000)});
   if(!response.ok){
    const body=await response.json().catch(()=>({})) as {error?:string};
    throw Error(body.error||'Accounting CSV could not be prepared.');
   }
   const blob=await response.blob(),url=URL.createObjectURL(blob);
   try{const link=document.createElement('a');link.href=url;link.download='bankverto-'+provider+'-bank-import.csv';link.click();}
   finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
   const rows=Number(response.headers.get('X-Bankverto-Export-Count'));
   setMessage('Prepared '+(Number.isFinite(rows)?rows.toLocaleString('en-IN'):'selected')+
    ' bank-statement lines. Manually import into the correct bank account in '+(provider==='xero'?'Xero':'QuickBooks')+' and review duplicates before confirmation.');
  }catch(e){setError(e instanceof Error?e.message:'Accounting CSV export failed.')}finally{setBusy(false)}
 }
 return <details className="accounting-export">
  <summary>QuickBooks / Xero CSV</summary>
  <p className="muted">Download an import-compatible bank statement CSV for manual upload. This is not an OAuth connection or automatic synchronization. Import into the correct account and review for duplicate transactions.</p>
  <div className="workflow-form">
   <label>Completed statement<select value={selected} onChange={e=>setSelected(e.target.value)}>
     <option value="">Choose statement</option>
     {available.map(x=><option key={x.id} value={x.id}>{x.original_filename}</option>)}
   </select></label>
   <label>Accounting platform<select value={provider} onChange={e=>setProvider(e.target.value as 'quickbooks'|'xero')}>
    <option value="xero">Xero bank import CSV</option><option value="quickbooks">QuickBooks bank import CSV</option>
   </select></label>
   <button type="button" className="btn" disabled={busy||!selected} onClick={()=>void download()}>{busy?'Preparing…':'Download bank-import CSV'}</button>
  </div>
  {available.length===0&&<p className="muted">This client has no completed statements ready to import.</p>}
  {error&&<p role="alert" className="status warn">{error}</p>}
  {message&&<p role="status" className="status ok">{message}</p>}
  <p className="muted">Single statement and single currency, maximum 1,000 transactions. QuickBooks files also obey its 350 KB CSV limit. No statement is sent directly to an accounting provider.</p>
 </details>;
}
