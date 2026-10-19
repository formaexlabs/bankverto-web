'use client';
import {sourceNeedsReplacement} from '@/lib/processing-errors';
import {startVisiblePolling} from "@/lib/visible-polling";
import TableFrame from "@/app/components/TableFrame";
import {formatDateTime} from "@/lib/display-date";

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase/browser';
import ProcessingStatus from '../components/ProcessingStatus';
import ConfirmAction from '../components/ConfirmAction';

type Doc={id:string;original_filename:string;status:string;created_at:string};
type Job={enrichment_completed_rows?:number;enrichment_total_rows?:number;id:string;document_id:string;status:string;progress:number;stage:string|null;attempts:number;continuations:number;started_at:string|null;updated_at:string|null;error_code:string|null;error_message:string|null};
const friendlyError=(j:Job)=>({incomplete_statement_pages:'The source is missing statement pages. Upload the complete statement.',conflicting_source_balances:'The source prints conflicting balances. Request a consistent statement from the bank.',password_required:'This statement needs its PDF password.',invalid_password:'The password was not accepted. Try again.',file_too_large:'The file is too large.',quota_exceeded:'Your plan quota has been reached.',ai_provider_timeout:'Transaction processing timed out. Retry to continue from saved progress.',ai_rate_limit_unavailable:'AI Enrichment is temporarily busy. Saved progress can be resumed.',ai_retry_exhausted:'Transaction processing is paused after several interruptions. Retry to continue from saved progress.'}[j.error_code||'']||'Processing could not finish. Your saved progress is still available.');

export default function DashboardLive({initialDocs,initialJobs,workspaceId}:{initialDocs:Doc[];initialJobs:Job[];workspaceId:string}){
  const router=useRouter();
  const [docs,setDocs]=useState(initialDocs);
  const [jobs,setJobs]=useState<Record<string,Job>>(()=>Object.fromEntries(initialJobs.map(job=>[job.document_id,job])));
  const [busy,setBusy]=useState(false);
  const [deletingId,setDeletingId]=useState('');
  const [actionError,setActionError]=useState('');
  const supabase=useMemo(()=>createClient(),[]);
  const recoveredJobs=useRef(new Set<string>());

  const refresh=useCallback(async()=>{
    if(!workspaceId)return;
    const {data}=await supabase.from('documents').select('id,original_filename,status,created_at').eq('workspace_id',workspaceId).order('created_at',{ascending:false}).limit(10);
    if(data)setDocs(data as Doc[]);else throw Error('Could not load statements.');
    const ids=(data||[]).map(d=>d.id);
    if(!ids.length)return;
    const {data:jobRows}=await supabase.from('processing_jobs').select('id,document_id,status,progress,stage,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows').in('document_id',ids);
    if(jobRows)setJobs(Object.fromEntries((jobRows as Job[]).map((j:Job)=>[j.document_id,j])));
  },[supabase,workspaceId]);

  const hasActiveJob=docs.some(doc=>['queued','processing'].includes(doc.status));
  useEffect(()=>{
    if(!hasActiveJob)return;
    return startVisiblePolling(refresh,5000,()=>setActionError('Could not refresh processing status.'));
  },[hasActiveJob,refresh]);

  const retryJob=useCallback(async(jobId:string)=>{
    setBusy(true);setActionError('');
    try{
      const r=await fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({jobId})});
      if(!r.ok){const data=await r.json().catch(()=>({}));throw new Error(data.error||'Processing could not be started. Please try again.');}
      await refresh();
    }catch(e){setActionError(e instanceof Error?e.message:'Retry failed')}finally{setBusy(false)}
  },[refresh]);

  useEffect(()=>{
    const recovered=Object.values(jobs).find(job=>
      job.status==='failed' &&
      job.error_code==='platform_schema_recovered' &&
      !recoveredJobs.current.has(job.id)
    );
    if(!recovered||busy)return;
    recoveredJobs.current.add(recovered.id);
    void retryJob(recovered.id);
  },[jobs,busy,retryJob]);

  async function deleteDocument(documentId:string){
    setDeletingId(documentId);setActionError('');
    try{
      const r=await fetch('/api/documents/'+documentId,{method:'DELETE',signal:AbortSignal.timeout(30000)});
      const data=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(data.error||'Statement could not be deleted. Please try again.');
      setDocs(current=>current.filter(doc=>doc.id!==documentId));
      setJobs(current=>{
        const next={...current};
        delete next[documentId];
        return next;
      });
      router.refresh();
    }catch(e){
      setActionError(e instanceof Error?e.message:'Statement could not be deleted. Please try again.');
      return false;
    }finally{
      setDeletingId('');
    }
  }

  return <section className='card statements-card' style={{marginTop:18}}>
    <div className='section-head'><div><h2>Recent statements</h2><p className='muted'>Processing status updates automatically.</p></div><div className='row-actions'><Link className='btn' href='/statements'>All statements</Link><button className='btn' onClick={()=>void refresh().catch(()=>setActionError('Could not load statements.'))}>Refresh</button></div></div>
    {actionError&&<div className='status warn' style={{marginBottom:12}}>{actionError}</div>}
    {docs.length?<TableFrame label="Recent statements" className='table-wrap'><table className='table statement-table mobile-card-table'><thead><tr><th scope="col">File</th><th scope="col">Processing</th><th scope="col">Created</th><th scope="col"><span className='sr-only'>Actions</span></th></tr></thead><tbody>
      {docs.map(d=>{const j=jobs[d.id];const awaiting=d.status==='awaiting_input'||j?.status==='awaiting_input';return <tr key={d.id}>
        <td data-label='Statement'><Link href={'/statements/'+d.id}>{d.original_filename}</Link>{d.status==='completed'&&<div className='muted' style={{fontSize:12,marginTop:4}}>Ready to review & export</div>}</td>
        <td data-label="Processing">{j?<ProcessingStatus compact stage={j.stage} status={j.status} progress={j.progress} attempts={j.attempts} continuations={j.continuations} startedAt={j.started_at} updatedAt={j.updated_at} errorCode={j.error_code} completedRows={j.enrichment_completed_rows} totalRows={j.enrichment_total_rows}/>:<span className={'status '+(d.status==='completed'?'ok':awaiting?'warn':'')}>{d.status.replaceAll('_',' ')}</span>}{(d.status==='failed'||j?.status==='failed')&&<div className='error' style={{fontSize:12,marginTop:7}}>{j?friendlyError(j):'Processing failed.'}</div>}</td>
        <td data-label="Created">{formatDateTime(d.created_at)}</td>
        <td data-label='Actions'><div className='row-actions'>{awaiting&&<Link className='btn small' href={'/statements/'+d.id}>Enter password</Link>}{(d.status==='failed'||j?.status==='failed')&&j&&(sourceNeedsReplacement(j.error_code)?<Link className='btn small' href={'/statements/'+d.id}>View issue</Link>:<button className='btn small' disabled={busy} onClick={()=>j&&retryJob(j.id)}>Retry</button>)}<ConfirmAction label='Delete' title='Delete this statement?' description='The source file and processed transactions will be removed. Monthly quota already consumed by the upload is not restored.' confirmLabel='Delete statement' error={actionError} busy={deletingId===d.id} disabled={busy||Boolean(deletingId&&deletingId!==d.id)} onConfirm={()=>deleteDocument(d.id)}/></div></td>
      </tr>})}
    </tbody></table></TableFrame>:<p className='muted'>No statements yet. Upload your first one.</p>}

  </section>;
}

