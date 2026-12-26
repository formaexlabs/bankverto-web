'use client';

import {startVisiblePolling} from '@/lib/visible-polling';
import {formatDateTime} from '@/lib/display-date';
import {useCallback,useEffect,useMemo,useState,useTransition} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase/browser';
import {createTimeoutSignal} from '@/lib/abort-signal';
import {FileText,ArrowUpRight,RefreshCw,Trash2} from 'lucide-react';
import InlineConfirm from '../../components/InlineConfirm';
import ProcessingStatus from '../../components/ProcessingStatus';
import styles from '@/app/components/WorkspaceOverview.module.css';

type Doc={id:string;original_filename:string;status:string;created_at:string};
type Job={enrichment_completed_rows?:number;enrichment_total_rows?:number;id:string;document_id:string;status:string;progress:number;stage:string|null;attempts:number;continuations:number;started_at:string|null;updated_at:string|null;error_code:string|null;error_message:string|null};

const friendlyError=(j:Job)=>({
 incomplete_statement_pages:'The source is missing statement pages. Upload the complete statement.',
 conflicting_source_balances:'The source prints conflicting balances. Request a consistent statement from the bank.',
 password_required:'This statement needs its PDF password.',
 invalid_password:'The password was not accepted. Try again.',
 file_too_large:'The file is too large.',
 quota_exceeded:'Your plan quota has been reached.',
 ai_provider_timeout:'Transaction processing timed out. Retry to continue from saved progress.',
 ai_rate_limit_unavailable:'AI Enrichment is temporarily busy. Saved progress can be resumed.',
 ai_retry_exhausted:'Transaction processing is paused after several interruptions. Retry to continue from saved progress.',
}[j.error_code||'']||'Processing could not finish. Your saved progress is still available.');

function statusMeta(docStatus:string,job?:Job):{tone:'ready'|'active'|'warn'|'danger';label:string}{
 const s=job?.status||docStatus;
 if(docStatus==='completed')return {tone:'ready',label:'Ready'};
 if(s==='awaiting_input'||docStatus==='awaiting_input')return {tone:'warn',label:'Needs password'};
 if(s==='failed'||docStatus==='failed')return {tone:'danger',label:'Failed'};
 if(s==='partial'||docStatus==='partial')return {tone:'warn',label:'Partial'};
 if(['queued','processing','uploaded'].includes(s)||['queued','processing','uploaded'].includes(docStatus))return {tone:'active',label:'Processing'};
 return {tone:'active',label:docStatus.replaceAll('_',' ')};
}

export default function DashboardLive({initialDocs,initialJobs,workspaceId}:{initialDocs:Doc[];initialJobs:Job[];workspaceId:string}){
 const router=useRouter();
 const [,startTransition]=useTransition();
 const [docs,setDocs]=useState(initialDocs);
 const [jobs,setJobs]=useState<Record<string,Job>>(()=>Object.fromEntries(initialJobs.map(job=>[job.document_id,job])));
 const [deletingId,setDeletingId]=useState('');
 const [refreshing,setRefreshing]=useState(false);
 const [actionError,setActionError]=useState('');
 const supabase=useMemo(()=>createClient(),[]);

 const refresh=useCallback(async()=>{
  if(!workspaceId)return;
  setRefreshing(true);
  try{
   const {data}=await supabase.from('documents').select('id,original_filename,status,created_at').eq('workspace_id',workspaceId).order('created_at',{ascending:false}).limit(10);
   if(data)setDocs(data as Doc[]);else throw Error('Could not load statements.');
   const ids=(data||[]).map(d=>d.id);
   if(!ids.length)return;
   const {data:jobRows}=await supabase.from('processing_jobs').select('id,document_id,status,progress,stage,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows').in('document_id',ids);
   if(jobRows)setJobs(Object.fromEntries((jobRows as Job[]).map((j:Job)=>[j.document_id,j])));
  }finally{
   setRefreshing(false);
  }
 },[supabase,workspaceId]);

 const hasActiveJob=docs.some(doc=>['queued','processing'].includes(doc.status));
 useEffect(()=>{
  if(!hasActiveJob)return;
  return startVisiblePolling(refresh,5000,()=>setActionError('Could not refresh processing status.'));
 },[hasActiveJob,refresh]);

 async function deleteDocument(documentId:string){
  setDeletingId(documentId);setActionError('');
  const timeout=createTimeoutSignal(30000);
  try{
   const r=await fetch('/api/documents/'+documentId,{method:'DELETE',signal:timeout.signal});
   const data=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(data.error||'Statement could not be deleted. Please try again.');
   setDocs(current=>current.filter(doc=>doc.id!==documentId));
   setJobs(current=>{
    const next={...current};
    delete next[documentId];
    return next;
   });
   startTransition(()=>{router.refresh();});
  }catch(e){
   setActionError(e instanceof Error?e.message:'Statement could not be deleted. Please try again.');
   return false;
  }finally{
   timeout.cleanup();
   setDeletingId('');
  }
 }

 return <section className={styles.sectionCard} aria-label='Recent statements'>
  <div className={styles.sectionHead}>
   <div>
    <h2>Recent statements</h2>
    <p>Processing status updates automatically.</p>
   </div>
   <div className={styles.sectionHeadActions}>
    <Link className={styles.subtleLink} href='/transactions?tab=statements'>View all <ArrowUpRight size={14} aria-hidden="true"/></Link>
    <button
     type='button'
     className={styles.iconRefreshBtn}
     onClick={()=>void refresh().catch(()=>setActionError('Could not load statements.'))}
     disabled={refreshing}
     aria-label='Refresh statements'
     title='Refresh statements'
    >
     <RefreshCw size={15} className={refreshing?styles.spinning:undefined} aria-hidden="true"/>
    </button>
   </div>
  </div>
  {actionError&&<p role='alert' className='status warn' style={{margin:'12px 16px 0'}}>{actionError}</p>}
  {docs.length?<ul className={styles.statementList}>
   {docs.map(d=>{
    const j=jobs[d.id];
    const awaiting=d.status==='awaiting_input'||j?.status==='awaiting_input';
    const failed=d.status==='failed'||j?.status==='failed';
    const inFlight=['queued','processing','uploaded'].includes(d.status);
    const meta=statusMeta(d.status,j);
    return <li key={d.id} className={styles.statementRow}>
     <div className={styles.statementMain}>
      <span className={styles.docIcon} aria-hidden="true"><FileText size={16} strokeWidth={1.8}/></span>
      <div className={styles.docCopy}>
       <Link href={'/statements/'+d.id} className={styles.docTitle} title={d.original_filename}>{d.original_filename}</Link>
       <div className={styles.docMeta}>
        <time dateTime={d.created_at}>{formatDateTime(d.created_at)}</time>
        {d.status==='completed'&&<span className={styles.docMetaSep} aria-hidden="true">·</span>}
        {d.status==='completed'&&<span>Ready to review &amp; export</span>}
       </div>
       {inFlight&&j&&<div className={styles.docProgress}>
        <ProcessingStatus compact stage={j.stage} status={j.status} progress={j.progress} attempts={j.attempts} continuations={j.continuations} startedAt={j.started_at} updatedAt={j.updated_at} errorCode={j.error_code} completedRows={j.enrichment_completed_rows} totalRows={j.enrichment_total_rows}/>
       </div>}
       {failed&&<p className={styles.docError}>{j?friendlyError(j):'Processing failed.'}</p>}
      </div>
     </div>
     <div className={styles.statementAside}>
      <span className={styles.statusPill} data-tone={meta.tone}>
       <span className={styles.statusDot} aria-hidden="true"/>
       {meta.label}
      </span>
      <div className={styles.rowActions}>
       {awaiting&&<Link className={styles.rowTextAction} href={'/statements/'+d.id}>Enter password</Link>}
       {failed&&<Link className={styles.rowTextAction} href={'/statements/'+d.id}>Review issue</Link>}
       <Link className={styles.rowIconAction} href={'/statements/'+d.id} aria-label={`Open ${d.original_filename}`} title='Open statement'>
        <ArrowUpRight size={16} aria-hidden="true"/>
       </Link>
       <div className={styles.inlineConfirmWrap}>
        <InlineConfirm
         label={<Trash2 size={15} aria-hidden="true"/>}
         ariaLabel={`Delete ${d.original_filename}`}
         title='Delete this statement?'
         description='The source file and processed transactions will be removed. Monthly quota already consumed is not restored.'
         confirmLabel='Delete statement'
         keepLabel='Cancel'
         className={styles.rowDeleteBtn}
         error={actionError}
         busy={deletingId===d.id}
         disabled={Boolean(deletingId&&deletingId!==d.id)}
         onConfirm={()=>deleteDocument(d.id)}
        />
       </div>
      </div>
     </div>
    </li>;
   })}
  </ul>:<div className={styles.emptyState}>
   <span className={styles.emptyIcon} aria-hidden="true"><FileText size={22} strokeWidth={1.6}/></span>
   <h3>No statements yet</h3>
   <p>Upload your first bank statement to see its processing progress and review transactions.</p>
   <Link className='capsule-btn capsule-primary' href='/upload'>Upload statement</Link>
  </div>}
 </section>;
}
