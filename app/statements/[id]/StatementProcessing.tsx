'use client';
import {startVisiblePolling} from '@/lib/visible-polling';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import ProcessingStatus from '../../components/ProcessingStatus';
import {isRecoverableAIProviderError} from '@/lib/processing-errors';
type Job={enrichment_completed_rows?:number;enrichment_total_rows?:number;id:string;status:string;stage:string|null;progress:number|null;attempts:number;continuations:number;started_at:string|null;updated_at:string|null;error_code:string|null;error_message:string|null};
export default function StatementProcessing({job,documentStatus,canProcess,resumeUploadHref,uploadHref,supportHref='/support'}:{job:Job|null;documentStatus:string;canProcess:boolean;resumeUploadHref?:string;uploadHref:string;supportHref?:string}){
 const router=useRouter();const [password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');const recoveryStarted=useRef(false);
 const waitingForUpload=job?.stage==='awaiting_upload';
 const status=job?.status||documentStatus;const active=['queued','processing'].includes(status);const needsPassword=status==='awaiting_input';const recoverableAI=isRecoverableAIProviderError(job?.error_code);const extractionBlocked=job?.error_code==='ambiguous_ocr_table';const exhausted=(job?.attempts||0)>=5&&!recoverableAI;
 const recoveryWatch=status==='failed'&&(
  isRecoverableAIProviderError(job?.error_code)||
  ['platform_schema_recovered','enrichment_upgrade_available'].includes(job?.error_code||'')
 );
 useEffect(()=>{if(!active&&!recoveryWatch)return;return startVisiblePolling(()=>router.refresh(),active?5000:10000)},[active,recoveryWatch,router]);
 const jobId=job?.id;
 const startProcessing=useCallback(async()=>{if(!jobId||busy)return;setBusy(true);setError('');try{const r=await fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId,...(needsPassword?{password}:{})})});const d=await r.json();if(!r.ok)throw Error(d.error||'Processing could not start.');setPassword('');router.refresh()}catch(e){setError(e instanceof Error?e.message:'Could not connect. Try again.')}finally{setBusy(false)}},[jobId,busy,needsPassword,password,router]);
 function resume(e:React.FormEvent){e.preventDefault();void startProcessing()}
 useEffect(()=>{
  const priorRecovery=['platform_schema_recovered','enrichment_upgrade_available'].includes(job?.error_code||'');
  // Reprocess historical OCR failures at most once after the independently corroborated date release.
  // A one-time client marker prevents refresh/reconnect retry loops.
  const oldOCRFailure=job?.error_code==='ambiguous_ocr_table'
    &&!!job?.updated_at
    &&Number.isFinite(Date.parse(job.updated_at))
    &&Date.parse(job.updated_at)<Date.parse('2026-10-13T13:20:00Z')
    &&(job.attempts||0)<5;
  if((!priorRecovery&&!oldOCRFailure)||status!=='failed'||!canProcess||recoveryStarted.current)return;
  if(oldOCRFailure){
   try{
    const key='bankverto:ocr-dual-source-retry-v3:'+job?.id;
    if(localStorage.getItem(key)==='started')return;
    // Mark before dispatch so a failed request cannot loop automatically.
    localStorage.setItem(key,'started');
   }catch{return;}
  }
  recoveryStarted.current=true;
  void startProcessing();
 },[job?.error_code,job?.id,job?.updated_at,job?.attempts,status,canProcess,startProcessing]);
 return <section className="statement-progress"><ProcessingStatus stage={job?.stage||status} status={status} progress={job?.progress??0} attempts={job?.attempts??1} continuations={job?.continuations??0} startedAt={job?.started_at} updatedAt={job?.updated_at} errorCode={job?.error_code} completedRows={job?.enrichment_completed_rows} totalRows={job?.enrichment_total_rows}/>{waitingForUpload&&<div className="card"><h2>Finish the file transfer</h2><p className="muted">Processing will start automatically once the source file finishes uploading. To resume an interrupted transfer, choose the same original file.</p>{resumeUploadHref?<Link className="btn" href={resumeUploadHref}>Resume upload</Link>:<p className="muted">Ask the uploader to finish the file transfer.</p>}</div>}{job&&!waitingForUpload&&['failed','awaiting_input','queued'].includes(status)&&<div className="card"><h2>{needsPassword?'This PDF needs its password':status==='failed'?(extractionBlocked?'Extraction could not finish':'Resume statement processing'):'Ready for processing'}</h2><p className="muted">{exhausted?'The automatic retry limit has been reached. Contact support with this statement ID.':needsPassword?(job.error_code==='invalid_password'?'That password did not unlock this PDF. Check it and try again.':'Enter the password provided by your bank to read this PDF.'):recoverableAI?'Your transactions are extracted, but names and categories could not be completed. Retry to continue from saved progress. You do not need to upload the statement again.':extractionBlocked?'The bank statement columns could not be verified safely. The source file is saved and no financial values were guessed. A new extraction attempt is required; waiting on this page will not restart it. Retrying does not use additional page allowance.':'Your statement is saved. Retry processing without uploading it again or using more of your page allowance.'}</p>{job.error_code==='upload_incomplete'?<Link className="btn" href={uploadHref}>Start a new upload</Link>:!canProcess?<p className="muted">Ask the uploader or a practice administrator to resume this statement.</p>:exhausted?<Link className="btn" href={supportHref}>Contact support</Link>:<form onSubmit={resume} className="statement-resume">{needsPassword&&<label>PDF password<input type="password" autoComplete="off" autoFocus required maxLength={512} value={password} onChange={e=>setPassword(e.target.value)}/></label>}<button className="btn" disabled={busy}>{busy?'Starting…':needsPassword?'Unlock and resume':recoverableAI?'Resume processing':extractionBlocked?'Retry extraction':'Start processing'}</button></form>}{job.error_code&&<p className="field-hint">Reference: {job.error_code}</p>}{error&&<p role="alert" className="status warn">{error}</p>}</div>}</section>
}

