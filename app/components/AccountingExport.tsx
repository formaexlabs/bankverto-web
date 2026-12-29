'use client';
import TableFrame from "@/app/components/TableFrame";
import {useCallback,useEffect,useRef,useState} from 'react';
import {defaultIndianFyIst,indianFyOptionsIst,type Voucher,type VoucherWarning} from '@/lib/accounting';
import Link from 'next/link';
import ExportDialog from './ExportDialog';

type ExportJob={id:string;format:'tally_xml'|'tally_xlsx';status:string;row_count:number;error_code:string|null;created_at:string;expires_at:string};
type FyWarning={financialYear:string;start:string;end:string;outOfFyCount:number;dates:string[];action:'warn'|'filter'|'clamp'};
type UnmappedLedger={name:string;source:'missing_coa'|'unmapped_counterparty';suggestedGroup:string;count:number};
type PreviewSummary={totalDebit:string;totalCredit:string;byType:{Payment:number;Receipt:number;Contra:number};missingMasterCount:number};
type Preview={count:number;ready:number;issueCount:number;issues:{id:string;message:string}[];warningCount?:number;warnings?:VoucherWarning[];vouchers:Voucher[];masterOptions?:{names:string[];groups:string[]};unmappedCount?:number;unmappedLedgers?:UnmappedLedger[];fyWarning?:FyWarning|null;inlineMasterCount?:number;inlineMasterTotal?:number;inlineMasterOverflow?:boolean;summary?:PreviewSummary};

function defaultIndianFy():string{
  return defaultIndianFyIst();
}

function indianFyOptions():string[]{
  return indianFyOptionsIst();
}

export default function AccountingExport({workspaceId,clientId}:{workspaceId:string;clientId:string}){
  const [documents,setDocuments]=useState<{id:string;original_filename:string;status:string}[]>([]),[documentId,setDocumentId]=useState(''),[company,setCompany]=useState(''),[bankLedger,setBankLedger]=useState('');
  const [format,setFormat]=useState<'tally_xml'|'tally_xlsx'>('tally_xml'),[suspenseLedger,setSuspenseLedger]=useState('Suspense A/c'),[allowUnreviewed,setAllowUnreviewed]=useState(false);
  const [financialYear,setFinancialYear]=useState<string>(defaultIndianFy),[fyAction,setFyAction]=useState<'warn'|'filter'|'clamp'>('warn'),[dateBasis,setDateBasis]=useState<'posting'|'value'>('posting'),[includeInlineMasters,setIncludeInlineMasters]=useState(false),[includeExported,setIncludeExported]=useState(false);
  const [masterGroups,setMasterGroups]=useState<Map<string,string>>(()=>new Map()),[confirmMasters,setConfirmMasters]=useState(false);
  const [preview,setPreview]=useState<Preview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[planRequired,setPlanRequired]=useState(false);
  const [jobs,setJobs]=useState<ExportJob[]>([]),[jobError,setJobError]=useState(''),[queueMessage,setQueueMessage]=useState('');
  const suffix='?'+new URLSearchParams({workspaceId,clientId});
  const [profileLoading,setProfileLoading]=useState(true);
  const masterRequest=useRef<AbortController|null>(null);
  useEffect(()=>()=>masterRequest.current?.abort(),[]);
  useEffect(()=>{const controller=new AbortController();fetch('/api/ca/documents'+suffix,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:'no-store'}).then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error||'Could not load statements.');setDocuments(b.documents||[])}).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[suffix]);
  useEffect(()=>{const controller=new AbortController();fetch('/api/ca/tally-profile'+suffix,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])}).then(async r=>{if(!r.ok)return;const b=await r.json();if(controller.signal.aborted||!b.profile)return;setCompany(b.profile.company);setBankLedger(b.profile.bank_ledger);setSuspenseLedger(b.profile.suspense_ledger)}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setProfileLoading(false)});return()=>controller.abort()},[suffix]);
  const refreshJobs=useCallback(async(signal?:AbortSignal)=>{
    try{const response=await fetch('/api/export/tally'+suffix,{cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
      if(response.status===403){setJobs([]);return;}
      const payload=await response.json();if(!response.ok||!Array.isArray(payload.jobs))throw Error('Export history unavailable.');
      if(!signal?.aborted){setJobs(payload.jobs);setJobError('');}
    }catch(e){if(!signal?.aborted)setJobError(e instanceof Error?e.message:'Export history unavailable.');}
  },[suffix]);
  useEffect(()=>{const controller=new AbortController();const timer=setTimeout(()=>void refreshJobs(controller.signal),0);return()=>{clearTimeout(timer);controller.abort()}},[refreshJobs]);
  const pending=jobs.some(j=>j.status==='queued'||j.status==='processing');
  useEffect(()=>{if(!pending)return;const controller=new AbortController();let timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{if(!document.hidden)await refreshJobs(controller.signal);if(!controller.signal.aborted)timer=setTimeout(poll,4000);};
    timer=setTimeout(poll,4000);return()=>{controller.abort();clearTimeout(timer)}},[pending,refreshJobs]);
  async function prepare(download:boolean,overrideFyAction?:'warn'|'filter'|'clamp'){
    if(busy||profileLoading)return;
    const activeFyAction=overrideFyAction??fyAction;
    if(overrideFyAction)setFyAction(overrideFyAction);
    setBusy(true);setError('');setPlanRequired(false);setQueueMessage('');
    try{
      const r=await fetch('/api/export/tally'+suffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId,company,bankLedger,download,format,suspenseLedger,allowUnreviewed,financialYear,fyAction:activeFyAction,dateBasis,includeInlineMasters,includeExported}),signal:AbortSignal.timeout(60000)});
      if(!r.ok){const b=await r.json();setPlanRequired(b.code==='plan_required');throw Error(b.error||'Export unavailable.');}
      if(download){
        const contentType=(r.headers.get('content-type')||'').toLowerCase();
        if(contentType.includes('application/xml')||contentType.includes('spreadsheetml')){
          const blob=await r.blob();
          const url=URL.createObjectURL(blob);
          const a=document.createElement('a');
          a.href=url;
          a.download=format==='tally_xlsx'?'bankverto-tally-vouchers.xlsx':'bankverto-tally-vouchers.xml';
          document.body.appendChild(a);a.click();a.remove();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
          setQueueMessage(`Downloaded ${format==='tally_xlsx'?'Tally Excel':'Tally XML'} with your exact preview options.`);
        }else{
          const job=await r.json();
          if(r.status!==202||typeof job.exportId!=='string')throw Error('The export was not queued.');
          setQueueMessage('Export queued. You can leave this page and return to recent exports.');
          await refreshJobs();
        }
      }
      else {setPreview(await r.json());setMasterGroups(new Map());setConfirmMasters(false);}
    }catch(e){setError(e instanceof Error?e.message:'Could not prepare vouchers.');}finally{setBusy(false);}
  }
  async function downloadMasters(){
    if(busy||profileLoading||masterRequest.current||!confirmMasters||!preview?.masterOptions)return;
    const selections=preview.masterOptions.names.filter(name=>masterGroups.get(name)).map(name=>({name,group:masterGroups.get(name)}));
    if(!selections.length)return;
    const controller=new AbortController();masterRequest.current=controller;
    setBusy(true);setError('');setQueueMessage('');
    try{
      const response=await fetch('/api/export/tally'+suffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId,company,bankLedger,suspenseLedger,allowUnreviewed,masterSelections:selections,confirmMasters:true}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)])});
      if(!response.ok){const b=await response.json().catch(()=>({}));throw Error(b.error||'Ledger master export unavailable.');}
      const blob=await response.blob();controller.signal.throwIfAborted();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='bankverto-tally-ledger-masters.xml';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      setQueueMessage('Separate ledger-master XML prepared. Import into your test company, verify Chart of Accounts, then re-import and save its ledger list before checking vouchers again.');setConfirmMasters(false);
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not prepare ledger masters.');}finally{if(masterRequest.current===controller){masterRequest.current=null;if(!controller.signal.aborted)setBusy(false);}}
  }
  return <ExportDialog title="Export to Tally (experimental)"><div className='accounting-export-content'>
    <p className='status warn'><strong>Experimental — test company only.</strong> TallyPrime import and re-import have not been verified. Use a disposable company with synthetic data before relying on this export.</p>
    <p className='muted'>Export one bank statement at a time. Use the exact company and ledger names already created in Tally. INR Payment, Receipt and Contra vouchers are supported.</p>
    <form className='workflow-form' onSubmit={e=>{e.preventDefault();void prepare(false)}} onChange={()=>{if(masterRequest.current){masterRequest.current.abort();masterRequest.current=null;setBusy(false);}setPreview(null);setMasterGroups(new Map());setConfirmMasters(false)}}>
      <label>Statement<select required disabled={busy||profileLoading} value={documentId} onChange={e=>setDocumentId(e.target.value)}><option value=''>Choose a completed statement</option>{documents.filter(d=>d.status==='completed').map(d=><option key={d.id} value={d.id}>{d.original_filename}</option>)}</select></label>
      <label>Tally company (optional)<input disabled={busy||profileLoading} maxLength={160} value={company} onChange={e=>setCompany(e.target.value)} placeholder='e.g. Sharma Logistics Pvt Ltd'/></label>
      <label>Bank ledger<input required disabled={busy||profileLoading} maxLength={160} value={bankLedger} onChange={e=>setBankLedger(e.target.value)} placeholder='e.g. HDFC Bank - 0423'/></label>
      <label>Format<select disabled={busy||profileLoading} value={format} onChange={e=>setFormat(e.target.value as typeof format)}><option value="tally_xml">Tally XML</option><option value="tally_xlsx">TallyPrime Excel</option></select></label>
      <label>Indian Financial Year<select disabled={busy||profileLoading} value={financialYear} onChange={e=>{setFinancialYear(e.target.value);setFyAction('warn')}}>{indianFyOptions().map(fy=><option key={fy} value={fy}>{fy} (Apr 1 – Mar 31)</option>)}</select></label>
      <label>Suspense ledger<input required disabled={busy||profileLoading} maxLength={160} value={suspenseLedger} onChange={e=>setSuspenseLedger(e.target.value)}/></label>
      <div className="export-date-basis" role="group" aria-label="Export date basis">
        <span className="export-date-basis-label">Voucher date basis</span>
        <div className="export-pill-toggle">
          <button type="button" className={dateBasis==='posting'?'is-active':undefined} aria-pressed={dateBasis==='posting'} disabled={busy||profileLoading} onClick={()=>setDateBasis('posting')}>Posting Date</button>
          <button type="button" className={dateBasis==='value'?'is-active':undefined} aria-pressed={dateBasis==='value'} disabled={busy||profileLoading} onClick={()=>setDateBasis('value')}>Value Date</button>
        </div>
      </div>
      <label><input type="checkbox" disabled={busy||profileLoading} checked={allowUnreviewed} onChange={e=>setAllowUnreviewed(e.target.checked)}/> Allow unreviewed classification; use suspense for unmapped counterparties</label>
      <label><input type="checkbox" disabled={busy||profileLoading} checked={includeInlineMasters} onChange={e=>setIncludeInlineMasters(e.target.checked)}/> Include Tally Ledger Master definitions in XML</label>
      <label><input type="checkbox" disabled={busy||profileLoading} checked={includeExported} onChange={e=>setIncludeExported(e.target.checked)}/> Include previously exported transactions</label>
      <button className='btn' disabled={busy||profileLoading}>{profileLoading?'Loading profile…':busy?'Preparing…':'Check vouchers'}</button>
    </form>
    {error&&<p role='alert' className='status warn'>{error}{planRequired&&<> <Link href={'/ca/settings?'+new URLSearchParams({workspaceId,tab:'billing',billingView:'plans'})}>Upgrade CA workspace</Link></>}</p>}
    {preview&&<div className='voucher-preview'><p role='status'>{preview.ready} of {preview.count} transactions ready.{preview.issueCount?` ${preview.issueCount} need attention.`:' All voucher totals balance.'}{includeInlineMasters&&typeof preview.inlineMasterCount==='number'&&preview.inlineMasterCount>0?` ${preview.inlineMasterCount} ledger master definition(s) will be prepended.`:''}{preview.summary?` · Dr ₹${preview.summary.totalDebit} = Cr ₹${preview.summary.totalCredit} · Payment: ${preview.summary.byType.Payment}, Receipt: ${preview.summary.byType.Receipt}, Contra: ${preview.summary.byType.Contra} · Missing masters: ${preview.summary.missingMasterCount}`:''}</p>
      {preview.fyWarning&&preview.fyWarning.outOfFyCount>0&&<div role='alert' className='caldera-warn-banner'>
        <strong>Financial Year boundary check ({preview.fyWarning.financialYear}: {preview.fyWarning.start} to {preview.fyWarning.end})</strong>
        <span>{preview.fyWarning.outOfFyCount} statement row(s) fall outside {preview.fyWarning.financialYear}{preview.fyWarning.dates.length?` (e.g. ${preview.fyWarning.dates.slice(0,3).join(', ')})`:''}.{fyAction==='filter'?' Out-of-FY rows are filtered out.':fyAction==='clamp'?' Out-of-FY dates are clamped to the FY boundary.':' Choose whether to filter or clamp them.'}</span>
        <div className='caldera-warn-actions'>
          <button type='button' className={fyAction==='filter'?'is-active':undefined} disabled={busy} onClick={()=>void prepare(false,'filter')}>Filter to {preview.fyWarning.financialYear}</button>
          <button type='button' className={fyAction==='clamp'?'is-active':undefined} disabled={busy} onClick={()=>void prepare(false,'clamp')}>Clamp dates to FY</button>
          <button type='button' className={fyAction==='warn'?'is-active':undefined} disabled={busy} onClick={()=>void prepare(false,'warn')}>Keep all dates</button>
        </div>
      </div>}
      {typeof preview.unmappedCount==='number'&&preview.unmappedCount>0&&<div role='status' className='caldera-warn-banner'>
        <strong>Unmapped or generic ledgers detected ({preview.unmappedCount} row{preview.unmappedCount===1?'':'s'})</strong>
        <span>Some transactions are still mapped to {suspenseLedger} or unconfirmed counterparties{preview.unmappedLedgers?.length?`: ${preview.unmappedLedgers.slice(0,4).map(l=>`${l.name} (${l.count})`).join(', ')}`:''}. Review mappings or enable Ledger Master definitions before importing into TallyPrime.</span>
      </div>}
      {preview.inlineMasterOverflow&&<div role='alert' className='caldera-warn-banner'>
        <strong>Inline Ledger Masters limit exceeded ({preview.inlineMasterTotal} ledgers found)</strong>
        <span>Inline XML includes only the first 100 ledgers. Export the separate All Masters XML or complete Tally Setup to avoid missing ledgers on import.</span>
      </div>}
      {Array.isArray(preview.warnings)&&preview.warnings.length>0&&<div role='status' className='caldera-warn-banner'>
        <strong>Voucher warnings ({preview.warningCount??preview.warnings.length})</strong>
        <ul>{preview.warnings.slice(0,10).map((w,idx)=><li key={`${w.id}-${w.code}-${idx}`}>{w.message}</li>)}</ul>
      </div>}
      {preview.issues.length>0&&<ul>{preview.issues.map(i=><li key={i.id}>{i.message} <Link href={'/ca/documents/'+documentId+'?'+new URLSearchParams({workspaceId})}>Review statement</Link></li>)}</ul>}
      {preview.vouchers.length>0&&<TableFrame label="Accounting export checks" className='table-wrap'><table className="mobile-card-table"><caption>First {preview.vouchers.length} vouchers</caption><thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Ledger entries</th></tr></thead><tbody>{preview.vouchers.map(v=><tr key={v.id}><td data-label="Date">{v.date.slice(0,4)+'-'+v.date.slice(4,6)+'-'+v.date.slice(6)}</td><td data-label="Type">{v.type}</td><td data-label="Ledger entries">{v.entries.map((e,i)=><div key={i}>{e.ledger} · {e.debit?'Dr':'Cr'} INR {e.amount.replace(/^-/,'')}{e.billAllocations?.map(b=><small key={b.invoiceNumber}> · {b.invoiceNumber}: {b.amount.replace(/^-/,'')}</small>)}</div>)}</td></tr>)}</tbody></table></TableFrame>}
      {!!preview.masterOptions?.names.length&&!!preview.masterOptions?.groups.length&&<fieldset className="card tally-master-options" disabled={busy}>
       <legend>Optional: prepare missing ledger masters</legend>
       <p className="muted">Choose an existing parent group for each ledger you explicitly want to create. Nothing is imported automatically. Linked-bill, bank, suspense, Contra and case-conflicting ledgers must be set up directly in Tally.</p>
       {preview.masterOptions.names.map(name=><label key={name}>{name}<select value={masterGroups.get(name)||''} onChange={e=>{const group=e.target.value;setMasterGroups(previous=>new Map(previous).set(name,group));setConfirmMasters(false)}}><option value="">Do not create</option>{preview.masterOptions!.groups.map(group=><option key={group}>{group}</option>)}</select></label>)}
       <label><input type="checkbox" checked={confirmMasters} onChange={e=>setConfirmMasters(e.target.checked)}/> I checked the names and groups for this test company; prepare a separate master file only.</label>
       <button type="button" className="btn" disabled={busy||!confirmMasters||!preview.masterOptions.names.some(name=>masterGroups.get(name))} onClick={()=>void downloadMasters()}>Download ledger master XML</button>
       <p className="field-hint">Use Masters import with duplicate handling set to ignore, verify the result, then refresh the imported Chart of Accounts. Voucher export remains blocked until all ledgers exist in that chart.</p>
      </fieldset>}
      <p className='field-hint'>Check the import log and Day Book in your disposable test company. Re-import may create duplicate vouchers; do not assume duplicates are prevented.</p>
      <button type='button' className='btn primary' disabled={busy||preview.issueCount>0} onClick={()=>void prepare(true)}>Queue {format==='tally_xlsx'?'Tally Excel':'Tally XML'} export</button>
    </div>}
    <section aria-label="Recent Tally export jobs"><div className="section-actions"><h3>Recent exports</h3><button className="btn small" type="button" onClick={()=>void refreshJobs()}>Refresh</button></div>
     {queueMessage&&<p role="status">{queueMessage}</p>}{jobError&&<p role="alert" className="muted">{jobError}</p>}
     {jobs.length===0?<p className="muted">No recent Tally exports for this client. Completed files are retained for seven days.</p>:<ul>{jobs.map(job=><li key={job.id}><strong>{job.format==='tally_xml'?'Tally XML':'Tally Excel'}</strong> · {job.row_count} transactions · {job.status==='completed'?'Ready':job.status==='failed'?'Failed':job.status==='processing'?'Generating file':'Queued'}
      {job.status==='completed'&&<> · <a className="btn small" href={'/api/export/jobs/'+job.id+'/download'}>Download</a></>}
      {job.status==='failed'&&<p className="muted">{job.error_code==='tally_review_required'?'Review the voucher mappings and queue a new export.':'Create a new export after checking your inputs.'}</p>}</li>)}</ul>}
    </section>
  </div></ExportDialog>;
}
