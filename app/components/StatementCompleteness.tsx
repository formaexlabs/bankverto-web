'use client';
import TableFrame from "@/app/components/TableFrame";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {financialYearStart,type coverageReport} from '@/lib/statement-completeness';
import ConfirmAction from './ConfirmAction';

type Report=ReturnType<typeof coverageReport>;
type Lock={id:string;period_start:string;period_end:string;financial_account_id:string|null;signed_at:string};
export default function StatementCompleteness({workspaceId,clientId}:{workspaceId?:string;clientId?:string}){
  const [open,setOpen]=useState(false),[year,setYear]=useState(financialYearStart()),[accountId,setAccountId]=useState(''),[accounts,setAccounts]=useState<{id:string;name:string}[]>([]);
  const [report,setReport]=useState<Report|null>(null),[locks,setLocks]=useState<Lock[]>([]),[canManage,setCanManage]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reason,setReason]=useState(''),[refresh,setRefresh]=useState(0);
  const params=new URLSearchParams({year:String(year),...(workspaceId?{workspaceId}:{}),...(clientId?{clientId}:{}),...(accountId?{accountId}:{})});
  const suffix=params.toString();
  const requestKey=JSON.stringify([open,suffix,refresh,workspaceId,clientId]);
  const [renderedRequest,setRenderedRequest]=useState(requestKey);
  if(renderedRequest!==requestKey){setRenderedRequest(requestKey);setBusy(open&&!(workspaceId&&!clientId));setError('');setReport(null);}
  useEffect(()=>{if(!open||workspaceId)return;const controller=new AbortController();fetch('/api/accounts',{signal:controller.signal}).then(async r=>{if(r.ok){const b=await r.json();setAccounts(b.accounts||[])}}).catch(()=>{});return()=>controller.abort()},[open,workspaceId]);
  useEffect(()=>{
    if(!open||workspaceId&&!clientId)return;
    const controller=new AbortController();
    fetch('/api/completeness?'+suffix,{signal:controller.signal,cache:'no-store'}).then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error||'Coverage unavailable.');setReport(b.report);setLocks(b.locks||[]);setCanManage(b.canManage===true)}).catch(e=>{if(!controller.signal.aborted)setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setBusy(false)});
    return()=>controller.abort();
  },[open,suffix,refresh,workspaceId,clientId]);
  async function review(lock:boolean,from:string,to:string,selectedAccount=accountId){
    setBusy(true);setError('');
    try{
      const r=await fetch('/api/review?'+suffix,{method:'POST',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json'},body:JSON.stringify({lock,from,to,accountId:selectedAccount||null,reason})});
      const b=await r.json();if(!r.ok)throw Error(b.error||'Could not save review.');setReason('');setRefresh(n=>n+1);
    }catch(e){setError(e instanceof Error?e.message:'Could not save review.');return false;}finally{setBusy(false);}
  }
  const href=(id:string)=>workspaceId?'/ca/documents/'+id+'?'+new URLSearchParams({workspaceId}):'/statements/'+id;
  const name=(id:string)=>report?.statements.find(d=>d.id===id)?.filename||'Statement';
  return <details className='completeness-panel' open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>Financial-year coverage and review locks</summary>
    {workspaceId&&!clientId?<p className='muted'>Select a client above to check their accounts separately.</p>:<>
      <div className='workflow-form'><label>Indian financial year<select value={year} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:12},(_,i)=>financialYearStart()-i).map(y=><option key={y} value={y}>{y}–{String(y+1).slice(-2)} · April–March</option>)}</select></label>{!workspaceId&&<label>Account<select value={accountId} onChange={e=>setAccountId(e.target.value)}><option value=''>All accounts</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}<button type='button' className='btn small' disabled={busy} onClick={()=>setRefresh(n=>n+1)}>Refresh coverage</button></div>
      {busy&&<p role='status'>Checking statements…</p>}{error&&<p role='alert' className='status warn'>{error}</p>}
      {report&&<>
        <p className='muted'>Coverage uses periods printed on the statement or dates you confirmed while reviewing it. Transaction activity alone does not establish coverage.</p>
        {!report.statements.length?<p>No completed statements in this scope.</p>:<>
          {report.accounts.length>0&&<TableFrame label="Completeness checks" className='table-wrap'><table className="mobile-card-table"><caption>Statement coverage by account</caption><thead><tr><th scope="col">Account</th><th scope="col">Months without full coverage</th></tr></thead><tbody>{report.accounts.map(a=><tr key={a.key}><td data-label="Account">{accounts.find(x=>a.key.startsWith(x.id+'|'))?.name||a.key}</td><td data-label="Coverage gaps">{a.missingMonths.length?a.missingMonths.join(', '):'Every month covered by confirmed statement periods'}</td></tr>)}</tbody></table></TableFrame>}
          {report.unverified.length>0&&<p className='status warn'>{report.unverified.length} statements need an account or confirmed period. {report.unverified.slice(0,5).map(id=><Link key={id} className='coverage-link' href={href(id)}>{name(id)}</Link>)}</p>}
          {report.duplicates.length>0&&<p className='status warn'>{report.duplicates.length} identical-file pairs found. Keep one copy per account to avoid counting activity twice.</p>}
          {report.overlaps.length>0&&<p className='status warn'>{report.overlaps.length} overlapping statement periods need review.</p>}
          {report.bridges.length>0&&<ul className='coverage-bridges'>{report.bridges.map(b=><li key={b.first+b.second}>{name(b.first)} → {name(b.second)}: {b.matches===true?'closing and opening balances match':b.matches===false?'balance mismatch':'balance continuity could not be verified'}</li>)}</ul>}
          {canManage&&(workspaceId?!!clientId:!!accountId)&&<div className='period-review-actions'>
            <p>Locking a period prevents corrections, deletion and reprocessing for this {workspaceId?'client':'account'}. Reopening requires a recorded reason.</p>
            <ConfirmAction label='Sign off and lock financial year' title='Lock this financial year?' description='Confirm you have checked the coverage results and reviewed the transactions. A lock records your sign-off; it does not certify that missing statements are complete.' confirmLabel='Lock period' error={error} busy={busy} disabled={locks.some(l=>l.period_start<=report.end&&l.period_end>=report.start)} onConfirm={()=>review(true,report.start,report.end)}/>
          </div>}
        </>}
      </>}
      {canManage&&locks.length>0&&<div className='period-reopen'><label>Reason for reopening<input value={reason} onChange={e=>setReason(e.target.value)} minLength={5} maxLength={500} placeholder='Explain the correction needed'/></label>{locks.map(l=><div key={l.id}><span>Locked {l.period_start} to {l.period_end}</span> <button type='button' className='btn small' disabled={busy||reason.trim().length<5} onClick={()=>void review(false,l.period_start,l.period_end,l.financial_account_id||'')}>Reopen period</button></div>)}</div>}
    </>}
  </details>;
}
