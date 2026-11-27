'use client';
import TableFrame from "@/app/components/TableFrame";
import {useEffect,useState} from 'react';
import type {Voucher} from '@/lib/accounting';
import Link from 'next/link';
import ExportDialog from './ExportDialog';

type Preview={count:number;ready:number;issueCount:number;issues:{id:string;message:string}[];vouchers:Voucher[]};
export default function AccountingExport({workspaceId,clientId}:{workspaceId:string;clientId:string}){
  const [documents,setDocuments]=useState<{id:string;original_filename:string;status:string}[]>([]),[documentId,setDocumentId]=useState(''),[company,setCompany]=useState(''),[bankLedger,setBankLedger]=useState('');
  const [format,setFormat]=useState<'tally_xml'|'tally_xlsx'>('tally_xml'),[suspenseLedger,setSuspenseLedger]=useState('Suspense A/c'),[allowUnreviewed,setAllowUnreviewed]=useState(false);
  const [preview,setPreview]=useState<Preview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[planRequired,setPlanRequired]=useState(false);
  const suffix='?'+new URLSearchParams({workspaceId,clientId});
  useEffect(()=>{const controller=new AbortController();fetch('/api/ca/documents'+suffix,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:'no-store'}).then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error||'Could not load statements.');setDocuments(b.documents||[])}).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[suffix]);
  useEffect(()=>{const controller=new AbortController();fetch('/api/ca/tally-profile'+suffix,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])}).then(async r=>{if(!r.ok)return;const b=await r.json();if(controller.signal.aborted||!b.profile)return;setCompany(b.profile.company);setBankLedger(b.profile.bank_ledger);setSuspenseLedger(b.profile.suspense_ledger)}).catch(()=>{});return()=>controller.abort()},[suffix]);
  async function prepare(download:boolean){
    setBusy(true);setError('');setPlanRequired(false);
    try{
      const r=await fetch('/api/export/tally'+suffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId,company,bankLedger,download,format,suspenseLedger,allowUnreviewed}),signal:AbortSignal.timeout(60000)});
      if(!r.ok){const b=await r.json();setPlanRequired(b.code==='plan_required');throw Error(b.error||'Export unavailable.');}
      if(download){const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download='bankverto-tally-vouchers.'+(format==='tally_xlsx'?'xlsx':'xml');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
      else setPreview(await r.json());
    }catch(e){setError(e instanceof Error?e.message:'Could not prepare vouchers.');}finally{setBusy(false);}
  }
  return <ExportDialog title="Export to Tally (experimental)"><div className='accounting-export-content'>
    <p className='status warn'><strong>Experimental — test company only.</strong> TallyPrime import and re-import have not been verified. Use a disposable company with synthetic data before relying on this export.</p>
    <p className='muted'>Export one bank statement at a time. Use the exact company and ledger names already created in Tally. INR Payment, Receipt and Contra vouchers are supported.</p>
    <form className='workflow-form' onSubmit={e=>{e.preventDefault();void prepare(false)}} onChange={()=>setPreview(null)}>
      <label>Statement<select required value={documentId} onChange={e=>setDocumentId(e.target.value)}><option value=''>Choose a completed statement</option>{documents.filter(d=>d.status==='completed').map(d=><option key={d.id} value={d.id}>{d.original_filename}</option>)}</select></label>
      <label>Tally company<input required maxLength={160} value={company} onChange={e=>setCompany(e.target.value)}/></label>
      <label>Bank ledger<input required maxLength={160} value={bankLedger} onChange={e=>setBankLedger(e.target.value)} placeholder='Exact ledger name in Tally'/></label>
      <label>Format<select value={format} onChange={e=>setFormat(e.target.value as typeof format)}><option value="tally_xml">Tally XML</option><option value="tally_xlsx">TallyPrime Excel</option></select></label>
      <label>Suspense ledger<input required maxLength={160} value={suspenseLedger} onChange={e=>setSuspenseLedger(e.target.value)}/></label>
      <label><input type="checkbox" checked={allowUnreviewed} onChange={e=>setAllowUnreviewed(e.target.checked)}/> Allow unreviewed classification; use suspense for unmapped counterparties</label>
      <button className='btn' disabled={busy}>{busy?'Preparing…':'Check vouchers'}</button>
    </form>
    {error&&<p role='alert' className='status warn'>{error}{planRequired&&<> <Link href={'/ca/billing/upgrade?'+new URLSearchParams({workspaceId})}>Upgrade CA workspace</Link></>}</p>}
    {preview&&<div className='voucher-preview'><p role='status'>{preview.ready} of {preview.count} transactions ready.{preview.issueCount?` ${preview.issueCount} need attention.`:' All voucher totals balance.'}</p>
      {preview.issues.length>0&&<ul>{preview.issues.map(i=><li key={i.id}>{i.message} <Link href={'/ca/documents/'+documentId+'?'+new URLSearchParams({workspaceId})}>Review statement</Link></li>)}</ul>}
      {preview.vouchers.length>0&&<TableFrame label="Accounting export checks" className='table-wrap'><table className="mobile-card-table"><caption>First {preview.vouchers.length} vouchers</caption><thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Ledger entries</th></tr></thead><tbody>{preview.vouchers.map(v=><tr key={v.id}><td data-label="Date">{v.date.slice(0,4)+'-'+v.date.slice(4,6)+'-'+v.date.slice(6)}</td><td data-label="Type">{v.type}</td><td data-label="Ledger entries">{v.entries.map((e,i)=><div key={i}>{e.ledger} · {e.debit?'Dr':'Cr'} INR {e.amount.replace(/^-/,'')}</div>)}</td></tr>)}</tbody></table></TableFrame>}
      <p className='field-hint'>Check the import log and Day Book in your disposable test company. Re-import may create duplicate vouchers; do not assume duplicates are prevented.</p>
      <button type='button' className='btn primary' disabled={busy||preview.issueCount>0} onClick={()=>void prepare(true)}>Download {format==='tally_xlsx'?'Tally Excel':'Tally XML'}</button>
    </div>}
  </div></ExportDialog>;
}
