'use client';

import {enrichmentCoverageLabel,enrichmentSecondsRemaining} from '@/lib/enrichment-progress';
import {useEffect,useMemo,useRef,useState} from 'react';
import {extractionErrorHint,isRecoverableAIProviderError,isExtractionFailure,isLegacyLayoutProviderError} from '@/lib/processing-errors';
import {useBrowserClock} from '@/lib/browser-clock';
import {createTimeoutSignal} from '@/lib/abort-signal';
import styles from './WorkspaceTasks.module.css';

const PIPELINE=[
 {key:'uploading',label:'Upload'},
 {key:'reading',label:'Read'},
 {key:'extracting',label:'Extract'},
 {key:'cleaning',label:'Clean'},
 {key:'enriching',label:'Organise'},
 {key:'validating',label:'Validate'},
 {key:'finalizing',label:'Finalize'},
] as const;

const STAGE_ALIASES:Record<string,string>={
 awaiting_upload:'awaiting_upload',
 preparing:'uploading',uploading:'uploading',queuing:'uploading',starting:'uploading',queued:'uploading',
 dispatched:'uploading',downloading:'reading',reading:'reading',
 extracting:'extracting',cloudflare_vision:'extracting',native_parsing:'extracting',normalizing:'cleaning',cleaning:'cleaning',
 enriching:'enriching',validating_transactions:'validating',validating:'validating',
 partial:'partial',finalizing:'finalizing',completed:'completed',failed:'failed',awaiting_input:'awaiting_input',
 worker_claimed:'resume',continuing:'resume',retrying:'resume',provider_backoff:'resume',
};

const STATUS_COPY:Record<string,string>={
 awaiting_upload:'Waiting for the source file',
 uploading:'Securing your statement',
 reading:'Reading the document',
 extracting:'Extracting transactions with AI',
 cleaning:'Cleaning statement narration',
 enriching:'Organising transactions',
 validating:'Verifying opening & closing balances',
 finalizing:'Saving your transactions',
 partial:'Partial statement needs source dates',
 completed:'Statement ready',
 failed:'Needs attention',
 awaitng_input_fallback:'Password required',
 awaiting_input:'Password required',
};

function calmFailedTitle(errorCode?:string|null){
 if(errorCode==='monthly_page_limit_reached'||errorCode==='ca_page_quota_reached')return 'Monthly page limit reached';
 if(errorCode==='password_required'||errorCode==='invalid_password')return 'Password required';
 if(errorCode==='recovery_window_expired')return 'File expired';
 if(errorCode==='ledger_write_failed')return "We couldn't save your transactions";
 if(isExtractionFailure(errorCode)||isLegacyLayoutProviderError(errorCode))return 'Statement extraction failed';
 return 'Could not finish processing';
}

function calmFailedBadge(errorCode?:string|null){
 if(errorCode==='monthly_page_limit_reached'||errorCode==='ca_page_quota_reached')return 'Monthly page limit reached';
 if(errorCode==='password_required'||errorCode==='invalid_password')return 'Password required';
 if(errorCode==='recovery_window_expired')return 'File expired';
 if(errorCode==='ledger_write_failed')return 'Save interrupted';
 return 'Paused';
}

function stageFromProgress(progress:number){
 if(progress>=94)return 'finalizing';
 if(progress>=82)return 'validating';
 if(progress>=60)return 'enriching';
 if(progress>=50)return 'cleaning';
 if(progress>=20)return 'extracting';
 if(progress>=10)return 'reading';
 return 'uploading';
}

export function processingStage(stage?:string|null,status?:string|null,progress?:number|null){
 // A terminal database status wins over a stale/replayed stage update.
 const terminalStatus=(status||'').toLowerCase();
 if(['completed','failed','partial','awaiting_input','cancelled'].includes(terminalStatus))return terminalStatus==='cancelled'?'failed':terminalStatus;
 const raw=(stage||status||'queued').toLowerCase();
 const mapped=STAGE_ALIASES[raw]||raw;
 if(mapped==='resume')return stageFromProgress(Math.max(0,Math.min(100,Number(progress||0))));
 if(PIPELINE.some(item=>item.key===mapped)||['completed','failed','partial','awaiting_input','awaiting_upload'].includes(mapped))return mapped;
 return stageFromProgress(Math.max(0,Math.min(100,Number(progress||0))));
}

function supportingCopy(current:string,attempts:number,errorCode?:string|null,expiredFromErrorCode?:string|null){
 if(current==='partial')return 'The verified rows are a private draft. Complete missing dates from the original source, then resume validation and required enrichment. Export remains blocked.';
 if(current==='completed')return 'Transactions are available. Compare extracted values and descriptions with your original statement.';
 if(current==='failed'){
  if(errorCode==='monthly_page_limit_reached'||errorCode==='ca_page_quota_reached')return 'Your monthly page allowance is full. Upgrade your plan to finish processing this statement.';
  if(errorCode==='password_required'||errorCode==='invalid_password')return 'Enter the PDF password provided by your bank to unlock and process this statement.';
  if(errorCode==='recovery_window_expired'){
   if(expiredFromErrorCode==='password_required'||expiredFromErrorCode==='invalid_password'){
    return 'This password-protected PDF expired before it was unlocked. Upload a fresh copy and enter its password to process it.';
   }
   return 'The temporary source file expired. Upload a fresh copy of the statement to process it.';
  }
  if(errorCode==='ledger_write_failed')return "Your statement was read, but a temporary issue interrupted saving. Try again below—this won't use any page credits.";
  const hint=extractionErrorHint(errorCode);
  if(hint)return hint;
  if(errorCode==='empty_transaction_table')return 'Processing started, but the transaction table could not be read. No transactions were saved. Your original file is still available for retry or support.';
  if(errorCode==='incomplete_statement_pages')return 'The printed page count shows missing pages. Upload the complete original PDF with every page and no cropped rows. No transactions were finalized.';
  if(errorCode==='conflicting_source_balances')return 'The source prints conflicting balances for the same labelled date. Ask your bank for a consistent statement. No transactions were finalized.';
  if(errorCode==='ambiguous_ocr_table')return 'Extraction stopped because the financial columns could not be verified. Waiting on this page will not resume the failed job.';
  if(errorCode==='incomplete_ocr_table'||errorCode==='incomplete_extraction')return 'Extraction stopped because one or more transaction rows could not be verified. Your source file remains saved; contact support if retries are exhausted.';
  if(errorCode==='ocr_balance_mismatch')return 'Extraction stopped because transaction amounts did not reconcile to the printed running balances. No incomplete results were saved.';
  if(errorCode==='processing_contract_error')return 'The results could not be saved. Try again after the service is updated.';
  if(errorCode==='platform_schema_recovered')return 'The service issue is fixed. Retry to continue from saved progress.';
  if(errorCode==='enrichment_upgrade_available')return 'Transaction names and descriptions can now be updated. Retry to apply the update.';
  if(isRecoverableAIProviderError(errorCode))return 'The processing provider is temporarily unavailable. Your file and saved progress remain available for retry.';
  return 'Your file and saved progress are still available. Retry when you are ready.';
 }
 if(current==='awaiting_input')return 'Enter the statement password to continue from the saved document.';
 if(current==='awaiting_upload')return 'Processing starts automatically after the source file finishes uploading.';
 if(current==='enriching')return 'Reading transaction descriptions to identify names and categories. Original bank text stays available.';
 if(current==='validating')return 'Checking transaction amounts and balances before saving.';
 if(attempts>1)return 'Processing has resumed from saved progress.';
 return 'Progress is saved as the statement is processed. Retries continue from the last saved step.';
}

function formatEta(seconds:number){
 const minutes=Math.max(1,Math.ceil(seconds/60));
 if(minutes===1)return 'about 1 min';
 if(minutes<60)return `about ${minutes} min`;
 const hours=Math.floor(minutes/60),rest=minutes%60;
 return rest?`about ${hours}h ${rest}m`:`about ${hours}h`;
}

type Sample={progress:number;at:number};

export default function ProcessingStatus({
 stage,status,progress,attempts=1,errorCode,compact=false,startedAt,updatedAt,continuations=0,completedRows,totalRows,expiredFromErrorCode,pageCount,jobId,onSliceComplete,
}:{
 stage?:string|null;
 status?:string|null;
 progress?:number|null;
 attempts?:number|null;
 errorCode?:string|null;
 compact?:boolean;
 startedAt?:string|null;
 updatedAt?:string|null;
 continuations?:number|null;
 completedRows?:number|null;
 totalRows?:number|null;
 expiredFromErrorCode?:string|null;
 pageCount?:number|null;
 jobId?:string|null;
 onSliceComplete?:()=>void;
}){
 const rawProgress=Number(progress||0);
 const safeProgress=Number.isFinite(rawProgress)?Math.max(0,Math.min(100,rawProgress)):0;
 const current=processingStage(stage,status,safeProgress);
 const coverageLabel=enrichmentCoverageLabel(completedRows,totalRows);
 const index=PIPELINE.findIndex(item=>item.key===current);
 const terminal=['completed','failed','partial','awaiting_input'].includes(current);
 // A checkpoint handoff keeps verified pages saved and restarts automatically within seconds.
 // Show that real progress instead of an empty "queued" state, which reads as a stalled job.
 const resuming=status==='queued'&&String(stage||'').toLowerCase()==='continuing'&&safeProgress>=30;
 const queued=status==='queued'&&current!=='awaiting_upload'&&!resuming;
 const active=!terminal&&current!=='awaiting_upload'&&!queued;
 const determinate=safeProgress>0&&!terminal&&current!=='awaiting_upload'&&!queued;
 const attemptCount=Math.max(1,Number(attempts||1));
 const continuationCount=Math.max(0,Number(continuations||0));
 const showAttempt=attemptCount>1&&(Boolean(errorCode)||status==='failed');
 const sliceInFlightRef=useRef(false);
 const [sliceError,setSliceError]=useState('');
 const triggerSliceRef=useRef<(()=>void)|null>(null);
 useEffect(()=>{
  const isRunnable=(status==='queued'||status==='processing'||status==='retrying')&&current!=='awaiting_upload'&&Boolean(jobId);
  if(!isRunnable||!jobId)return;
  let cancelled=false;
  let chainTimer:ReturnType<typeof setTimeout>|null=null;
  const runSlice=()=>{
   if(cancelled||sliceInFlightRef.current)return;
   sliceInFlightRef.current=true;
   const timeout=createTimeoutSignal(30_000);
   fetch('/api/process',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    signal:timeout.signal,
    body:JSON.stringify({jobId}),
   })
    .then(async res=>{
     const rawText=await res.text().catch(()=>'');
     let payload:Record<string,unknown>|null=null;
     try{
      payload=rawText?(JSON.parse(rawText) as Record<string,unknown>):null;
     }catch{
      payload=null;
     }
     if(cancelled)return;
     if(res.ok&&payload){
      setSliceError('');
      onSliceComplete?.();
      if(payload?.hasMore===true||payload?.status==='queued'||payload?.status==='processing'||payload?.status==='retrying'){
       if(chainTimer)clearTimeout(chainTimer);
       chainTimer=setTimeout(runSlice,100);
      }
     }else{
      const msg=typeof payload?.error==='string'?payload.error:`Processing request returned HTTP ${res.status}.`;
      setSliceError(msg);
     }
    })
    .catch(()=>{
     if(!cancelled)setSliceError('Could not reach the processing worker.');
    })
    .finally(()=>{
     timeout.cleanup();
     sliceInFlightRef.current=false;
    });
  };
  triggerSliceRef.current=runSlice;
  runSlice();
  const fallback=setInterval(runSlice,15_000);
  const onVis=()=>{if(document.visibilityState==='visible')runSlice();};
  document.addEventListener('visibilitychange',onVis);
  return()=>{
   cancelled=true;
   triggerSliceRef.current=null;
   if(chainTimer)clearTimeout(chainTimer);
   clearInterval(fallback);
   document.removeEventListener('visibilitychange',onVis);
  };
 },[jobId,status,current,onSliceComplete]);
 const totalPages=pageCount&&pageCount>0?pageCount:null;
 // The worker reports progress = 30 + floor(29 * pagesSaved / totalPages) while reading, so
 // invert exactly that formula. (The old (progress-20)/62 mapping showed "page 6 of 38" for page 1.)
 const currentPage=current==='extracting'&&totalPages&&safeProgress>=30&&safeProgress<=59
  ?Math.min(totalPages,Math.floor(((safeProgress-30)/29)*totalPages)+1)
  :null;
 const queuedLabel=isRecoverableAIProviderError(errorCode)
  ?'Waiting for processing capacity'
  :(attemptCount>1||continuationCount>0)?'Waiting to resume processing':'Queued for AI extraction';
 const label=queued?queuedLabel:resuming?'Continuing with saved pages':current==='failed'?calmFailedTitle(errorCode):currentPage&&totalPages?`Extracting transactions with AI (page ${currentPage} of ${totalPages})`:STATUS_COPY[current]||'Processing statement';
 const step=queued?0:index>=0?index+1:current==='completed'?PIPELINE.length:0;
 const percent=current==='completed'?100:current==='failed'?Math.min(99,safeProgress):safeProgress;
 const clock=useBrowserClock();
 const phase=`${current}:${current==='enriching'?totalRows:''}`;
 const rounded=current==='enriching'?Number(completedRows||0):Math.round(percent*10)/10;
 const sampleKey=JSON.stringify([active,phase,rounded]);
 const [history,setHistory]=useState<{key:string;phase:string;samples:Sample[]}>({key:'',phase:'',samples:[]});
 useEffect(()=>{
  setHistory(currentHistory=>{
   if(currentHistory.key===sampleKey)return currentHistory;
   const now=clock??Date.parse(updatedAt||startedAt||'');
   const prior=currentHistory.phase===phase?currentHistory.samples:[];
   const last=prior.at(-1);
   const samples=!active||percent<=0||percent>=100||!Number.isFinite(now)?[]:
    [...(last&&rounded<last.progress?[]:prior),{progress:rounded,at:now}].filter(sample=>now-sample.at<=180000).slice(-8);
   return {key:sampleKey,phase,samples};
  });
 },[sampleKey,active,phase,rounded,percent,clock,updatedAt,startedAt]);
 let etaSeconds:number|null=null;
 const usable=history.phase===phase?history.samples:[];
 if(active&&usable.length>=2){
  const first=usable[0],latest=usable.at(-1)!;
  const delta=latest.progress-first.progress,elapsed=(latest.at-first.at)/1000;
  if(current==='enriching')etaSeconds=enrichmentSecondsRemaining(rounded,Number(totalRows),delta,elapsed);
  else if(delta>=1&&elapsed>=4)etaSeconds=(100-percent)/(delta/elapsed);
 }
 if(active&&current!=='enriching'&&etaSeconds===null&&attemptCount===1&&continuationCount===0&&startedAt&&percent>=15&&clock!==null){
  const elapsed=(clock-Date.parse(startedAt))/1000;
  if(Number.isFinite(elapsed)&&elapsed>=20&&elapsed<3600)etaSeconds=elapsed*(100-percent)/Math.max(percent,1);
 }
 etaSeconds=etaSeconds!==null&&Number.isFinite(etaSeconds)?Math.max(15,Math.min(21600,etaSeconds)):null;

 const etaLabel=useMemo(()=>{
  if(!active)return '';
  if(current==='enriching'&&totalRows&&completedRows===totalRows)return 'Final checks next';
  if(etaSeconds===null)return 'Estimating time remaining';
  const prefix=current==='enriching'?'Organising':'ETA';
  const spread=(attemptCount>1||continuationCount>0)?0.38:0.22;
  const low=Math.max(10,etaSeconds*(1-spread));
  const high=Math.max(low,etaSeconds*(1+spread));
  if(high-low<40)return `${prefix} ${formatEta(etaSeconds)}`;
  return `${prefix} ${formatEta(low).replace('about ','')}–${formatEta(high).replace('about ','')}`;
 },[active,etaSeconds,attemptCount,continuationCount,current,completedRows,totalRows]);

 const checkpointLabel=useMemo(()=>{
  if(!updatedAt||clock===null)return continuationCount?`${continuationCount} checkpoint continuations`:'Progress saved as you go';
  const age=Math.max(0,clock-Date.parse(updatedAt));
  if(!Number.isFinite(age))return 'Progress saved as you go';
  if(age<65000)return 'Status updated just now';
  if(age>=86400000)return `Updated ${Math.floor(age/86400000)}d ago`;
  const mins=Math.max(1,Math.round(age/60000));
  if(mins>=60)return `Updated ${Math.floor(mins/60)}h ago`;
  return `Updated ${mins}m ago`;
 },[updatedAt,continuationCount,clock]);

 return <div className={`processing-status ${compact?'processing-compact':styles.processing} processing-${current}`} role='status' aria-live='polite' aria-label={`${label}${determinate?`, ${Math.round(percent)} percent complete${coverageLabel?`, ${coverageLabel}`:''}`:''}`}>
   <div className='processing-head'>
    <div className='processing-copy'>
     {!compact&&<span className='processing-kicker'>Processing workspace</span>}
     <strong>{label}</strong>
     {!compact&&<small>{queued?(attemptCount>1||continuationCount>0||isRecoverableAIProviderError(errorCode)?'Your file and saved progress are safe. Processing will continue automatically when capacity is available. You can leave this page.':'Your statement is queued for AI extraction. Progress updates automatically as each page completes.'):resuming?'Pages already read are saved. The next batch starts automatically in a few seconds. You can leave this page.':supportingCopy(current,attemptCount,errorCode,expiredFromErrorCode)}</small>}
     {coverageLabel&&<small>{coverageLabel}</small>}
    </div>
    <div className='processing-meta'>
     {determinate&&<b>{Math.round(percent)}%</b>}
     {active&&<span className='processing-eta'>{etaLabel}</span>}{current==='failed'&&<span className='processing-eta'>{calmFailedBadge(errorCode)}</span>}
    </div>
   </div>
   {!terminal&&<div className={`processing-track ${determinate?'is-determinate':'is-indeterminate'}`} role={determinate?'progressbar':undefined} aria-hidden={!determinate} aria-label={determinate?'Statement processing progress':undefined} aria-valuemin={determinate?0:undefined} aria-valuemax={determinate?100:undefined} aria-valuenow={determinate?Math.round(percent):undefined}>
    <span style={determinate?{transform:`scaleX(${percent/100})`}:undefined}/>
   </div>}
   {!compact&&<div className='processing-facts'>
    <span>{queued?'Queued':step>0&&!terminal?`Step ${step} of ${PIPELINE.length}`:current==='completed'?'7 of 7 stages complete':checkpointLabel}</span>
    <span>{step>0&&!terminal?checkpointLabel:''}{showAttempt?` · Attempt ${attemptCount}`:''}</span>
   </div>}
   {sliceError&&!terminal&&(
    <div role='alert' className='status warn' style={{marginTop:10,display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}>
     <span>{sliceError}</span>
     <button type='button' className='btn' onClick={()=>{setSliceError('');triggerSliceRef.current?.();}}>Retry</button>
    </div>
   )}
   {!compact&&(current==='completed'||!terminal&&current!=='awaiting_upload'&&!queued)&&<ol className='processing-stages' aria-label='Processing stages'>
    {PIPELINE.map((item,itemIndex)=>{
     const done=current==='completed'||itemIndex<index;
     const activeStep=item.key===current;
     return <li key={item.key} className={activeStep?'active':done?'done':''} aria-current={activeStep?'step':undefined}>
      <span className='processing-step-number' aria-hidden='true'>{done?'✓':itemIndex+1}</span>
      <span className='processing-step-label'>{item.label}<span className='sr-only'>{done?', complete':activeStep?', in progress':', pending'}</span></span>
     </li>
    })}
   </ol>}
  </div>;
}
