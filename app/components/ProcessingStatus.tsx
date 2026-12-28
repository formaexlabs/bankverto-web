'use client';

import {enrichmentCoverageLabel,enrichmentSecondsRemaining} from '@/lib/enrichment-progress';
import {useEffect,useId,useMemo,useState} from 'react';
import {extractionErrorHint,isRecoverableAIProviderError,isExtractionFailure,isLegacyLayoutProviderError} from '@/lib/processing-errors';
import {useBrowserClock} from '@/lib/browser-clock';
import {ageLabel,savedPagesLabel,workerStateLabel,type JobTelemetry} from '@/lib/processing-telemetry';
import styles from './WorkspaceTasks.module.css';

function CheckIcon({className}:{className?:string}){
 return <svg viewBox='0 0 16 16' fill='none' aria-hidden='true' className={className}><path d='M3.5 8.5L6.5 11.5L12.5 4.5' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' className={styles.checkPath}/></svg>;
}

function SuccessRingIcon(){
 return <svg viewBox='0 0 20 20' fill='none' aria-hidden='true' width='20' height='20'><circle cx='10' cy='10' r='9' stroke='currentColor' strokeWidth='1.5'/><path d='M6 10.4L8.6 13L14 7.2' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round' strokeLinejoin='round'/></svg>;
}

function SpinnerArcIcon({className}:{className?:string}){
 return <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className={className}><circle cx='12' cy='12' r='10' stroke='currentColor' strokeOpacity='0.2' strokeWidth='2'/><path d='M12 2a10 10 0 0 1 10 10' stroke='currentColor' strokeWidth='2' strokeLinecap='round'/></svg>;
}

function ChevronDownIcon({className}:{className?:string}){
 return <svg viewBox='0 0 16 16' fill='none' aria-hidden='true' className={className}><path d='M4 6l4 4 4-4' stroke='currentColor' strokeWidth='1.6' strokeLinecap='round' strokeLinejoin='round'/></svg>;
}

function StatusGlyphIcon({kind}:{kind:'warn'|'error'|'queued'}){
 if(kind==='error')return <svg viewBox='0 0 20 20' fill='none' aria-hidden='true' width='20' height='20'><circle cx='10' cy='10' r='8.5' stroke='currentColor' strokeWidth='1.5'/><path d='M10 6.2v4.6M10 13.4v.4' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round'/></svg>;
 if(kind==='queued')return <svg viewBox='0 0 20 20' fill='none' aria-hidden='true' width='20' height='20'><circle cx='10' cy='10' r='8.5' stroke='currentColor' strokeWidth='1.5'/><path d='M10 5.8v4.5l3 1.8' stroke='currentColor' strokeWidth='1.6' strokeLinecap='round' strokeLinejoin='round'/></svg>;
 return <svg viewBox='0 0 20 20' fill='none' aria-hidden='true' width='20' height='20'><circle cx='10' cy='10' r='8.5' stroke='currentColor' strokeWidth='1.5'/><path d='M8.2 7.2v5.6M11.8 7.2v5.6' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round'/></svg>;
}

const BASE_PIPELINE=[
 {key:'uploading',label:'Upload'},
 {key:'reading',label:'Read'},
 {key:'extracting',label:'Extract'},
 {key:'cleaning',label:'Clean'},
 {key:'enriching',label:'Organise'},
 {key:'validating',label:'Validate'},
 {key:'finalizing',label:'Finalize'},
] as const;

const SEMANTIC_PIPELINE=[
 ...BASE_PIPELINE,
 {key:'categorising',label:'Categorise'},
] as const;

export type SemanticDisplayState={
 state:'pending'|'leased'|'running'|'done'|'interrupted';
 consented:boolean;
 skipped?:number;
 remaining?:number;
 locked?:boolean;
 busy?:boolean;
 pending?:boolean;
 error?:string;
 retriesExhausted?:boolean;
 temporaryServiceIssue?:boolean;
 onResume?:()=>void;
};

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
 if(BASE_PIPELINE.some(item=>item.key===mapped)||['completed','failed','partial','awaiting_input','awaiting_upload'].includes(mapped))return mapped;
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
 if(current==='enriching')return 'Grouping merchants and applying your saved rules. Original bank text stays available.';
 if(current==='categorising')return 'AI descriptions and categories for remaining transactions. Extracted values are already ready below.';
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

// Ticks once a second only while real telemetry is shown, so "Last checkpoint 8s ago" stays honest.
function useSecondClock(enabled:boolean){
 const [now,setNow]=useState<number|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  const first=setTimeout(()=>setNow(Date.now()),0);
  const timer=setInterval(()=>setNow(Date.now()),1000);
  return ()=>{clearTimeout(first);clearInterval(timer);};
 },[enabled]);
 return enabled?now:null;
}

export default function ProcessingStatus({
 stage,status,progress,attempts=1,errorCode,compact=false,startedAt,updatedAt,continuations=0,completedRows,totalRows,expiredFromErrorCode,pageCount,telemetry,semantic,semanticExpected=false,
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
 /** Real page and lease telemetry from processing_jobs. */
 telemetry?:Omit<JobTelemetry,'status'>|null;
 /** Optional async semantic enrichment status merged into the unified status card. */
 semantic?:SemanticDisplayState|null;
 /** When true during extraction (stages 1-7), shows node 8 (Categorise) as pending. */
 semanticExpected?:boolean;
}){
 const rawProgress=Number(progress||0);
 const safeProgress=Number.isFinite(rawProgress)?Math.max(0,Math.min(100,rawProgress)):0;
 const current=processingStage(stage,status,safeProgress);
 const hasSemanticStep=Boolean(semantic?.consented||(current!=='completed'&&semanticExpected));
 const PIPELINE=hasSemanticStep?SEMANTIC_PIPELINE:BASE_PIPELINE;
 const semanticRunning=current==='completed'&&Boolean(semantic?.consented)&&['pending','leased','running'].includes(semantic?.state||'');
 const semanticInterrupted=current==='completed'&&Boolean(semantic?.consented)&&semantic?.state==='interrupted';
 const semanticDone=current==='completed'&&Boolean(semantic?.consented)&&semantic?.state==='done';
 const allCompleted=current==='completed'&&!semanticRunning&&!semanticInterrupted;
 const coverageLabel=enrichmentCoverageLabel(completedRows,totalRows);
 const index=semanticRunning||semanticInterrupted?PIPELINE.length-1:PIPELINE.findIndex(item=>item.key===current);
 const terminal=allCompleted||['failed','partial','awaiting_input'].includes(current)||semanticInterrupted;
 // A checkpoint handoff keeps verified pages saved and restarts automatically within seconds.
 // Show that real progress instead of an empty "queued" state, which reads as a stalled job.
 const resuming=status==='queued'&&String(stage||'').toLowerCase()==='continuing'&&safeProgress>=30;
 const queued=status==='queued'&&current!=='awaiting_upload'&&!resuming;
 const active=!terminal&&current!=='awaiting_upload'&&!queued;
 const determinate=safeProgress>0&&!terminal&&current!=='awaiting_upload'&&!queued;
 const attemptCount=Math.max(1,Number(attempts||1));
 const continuationCount=Math.max(0,Number(continuations||0));
 const showAttempt=attemptCount>1&&(Boolean(errorCode)||status==='failed');
 // Page numbers come from the worker's own telemetry. Nothing is inferred from the progress percentage.
 // When concurrent pages complete out of order, keep the headline page aligned with saved progress
 // so it never contradicts "Saved Y of N pages" underneath (e.g. never "page 3 of 38" with 4 saved).
 const totalPages=telemetry?.totalPages&&telemetry.totalPages>0?telemetry.totalPages:(pageCount&&pageCount>0?pageCount:null);
 const rawCurrentPage=current==='extracting'&&telemetry?.currentPage&&telemetry.currentPage>0&&totalPages
  ?Math.min(totalPages,telemetry.currentPage)
  :null;
 const completedPagesCount=typeof telemetry?.completedPages==='number'&&Number.isFinite(telemetry.completedPages)&&telemetry.completedPages>=0
  ?telemetry.completedPages
  :null;
 const currentPage=current==='extracting'&&totalPages
  ?(completedPagesCount!==null
    ?(completedPagesCount>=totalPages?totalPages:Math.min(totalPages,Math.max(rawCurrentPage??0,completedPagesCount+1)))
    :rawCurrentPage)
  :null;
 const tickNow=useSecondClock(!compact&&Boolean(telemetry)&&!terminal);
 const jobTelemetry:JobTelemetry={...telemetry,status};
 const pagesSavedLabel=telemetry?savedPagesLabel(jobTelemetry):null;
 const checkpointAgeLabel=telemetry?ageLabel(telemetry.lastCheckpointAt,tickNow,'Last checkpoint'):null;
 const workerLabel=telemetry&&!terminal?workerStateLabel(jobTelemetry,tickNow):null;
 const queuedLabel=isRecoverableAIProviderError(errorCode)
  ?'Waiting for processing capacity'
  :(attemptCount>1||continuationCount>0)?'Waiting to resume processing':'Queued for AI extraction';
 const label=semanticRunning?'Categorising transactions':semanticInterrupted?'Statement ready · Categorisation paused':queued?queuedLabel:resuming?'Continuing with saved pages':current==='failed'?calmFailedTitle(errorCode):currentPage&&totalPages?`Extracting transactions with AI (page ${currentPage} of ${totalPages})`:STATUS_COPY[current]||'Processing statement';
 const step=queued?0:semanticRunning?PIPELINE.length:index>=0?index+1:allCompleted?PIPELINE.length:0;
 const percent=allCompleted?100:current==='failed'?Math.min(99,safeProgress):safeProgress;
 const clock=useBrowserClock();
 const phase=`${current}:${current==='enriching'?totalRows:''}`;
 const rounded=current==='enriching'?Number(completedRows||0):Math.round(percent*10)/10;
 const sampleKey=JSON.stringify([active,phase,rounded]);
 const [history,setHistory]=useState<{key:string;phase:string;samples:Sample[]}>({key:'',phase:'',samples:[]});
 // Progress samples are recorded when the observed progress changes, derived during render.
 if(history.key!==sampleKey){
  const now=clock??Date.parse(updatedAt||startedAt||'');
  const prior=history.phase===phase?history.samples:[];
  const last=prior.at(-1);
  const samples=!active||percent<=0||percent>=100||!Number.isFinite(now)?[]:
   [...(last&&rounded<last.progress?[]:prior),{progress:rounded,at:now}].filter(sample=>now-sample.at<=180000).slice(-8);
  setHistory({key:sampleKey,phase,samples});
 }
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

 const [expanded,setExpanded]=useState(false);
 const baseId=useId();
 const detailsPanelId=`${baseId}-stages`;
 const halted=current==='failed'||current==='awaiting_input'||current==='partial'||semanticInterrupted;
 const showRail=!compact&&(allCompleted||semanticRunning||semanticInterrupted||(!terminal&&current!=='awaiting_upload'&&!queued)||halted);
 const completedCount=allCompleted?PIPELINE.length:semanticRunning||semanticInterrupted?PIPELINE.length-1:index>=0?index:0;
 const railFraction=allCompleted||semanticRunning||semanticInterrupted?1:index>=0?Math.min(1,Math.max(0,index/(PIPELINE.length-1))):0;
 const stageKind=(itemIndex:number)=>{
  if(allCompleted||itemIndex<index)return 'done' as const;
  if(semanticRunning&&itemIndex===PIPELINE.length-1)return 'active' as const;
  if(semanticInterrupted&&itemIndex===PIPELINE.length-1)return 'warn' as const;
  if(halted&&itemIndex===(index>=0?index:Math.max(0,BASE_PIPELINE.length-1)))return current==='failed'?'error' as const:'warn' as const;
  if(active&&itemIndex===index)return 'active' as const;
  return 'pending' as const;
 };

 const skippedCount=typeof semantic?.skipped==='number'&&semantic.skipped>0?semantic.skipped:0;
 const remainingCount=typeof semantic?.remaining==='number'&&semantic.remaining>0?semantic.remaining:null;
 const semanticPausedCopy=semantic?.retriesExhausted
  ?'Automatic AI categorisation paused after repeated attempts. Your extracted transactions and rule-based names are intact.'
  :semantic?.temporaryServiceIssue
   ?'AI categorisation paused briefly because the service was busy. Try continuing in a moment.'
   :remainingCount
    ?`AI refinement paused partway through (${remainingCount} ${remainingCount===1?'row':'rows'} remaining). Extracted values are intact.`
    :'AI refinement paused partway through. Extracted values and rule-based names are intact.';

 const renderStageList=(extraClass?:string)=>(
  <div className={`${styles.railWrap} ${PIPELINE.length===8?styles.railWrap8:''} ${extraClass||''}`}>
   <div className={styles.railTrack} aria-hidden='true'>
    <span className={styles.railFill} style={{transform:`scaleX(${railFraction})`}}/>
   </div>
   <ol className='processing-stages' aria-label='Processing stages'>
    {PIPELINE.map((item,itemIndex)=>{
     const kind=stageKind(itemIndex);
     const done=kind==='done';
     const activeStep=kind==='active';
     const isWarn=kind==='warn';
     const isError=kind==='error';
     const titleHint=item.key==='categorising'?'AI descriptions and categories':undefined;
     return <li key={item.key} title={titleHint} className={activeStep?'active':done?'done':isError?'failed':isWarn?'warn':''} aria-current={activeStep||isWarn||isError?'step':undefined}>
      <span className={`${styles.node} ${done?`${styles.nodeDone} ${styles.nodePop}`:activeStep?styles.nodeActive:isError?styles.nodeError:isWarn?styles.nodeWarn:''}`} aria-hidden='true'>
       {activeStep&&<><span className={styles.nodePulse}/><SpinnerArcIcon className={styles.spinnerSvg}/></>}
       {done&&<CheckIcon className={styles.checkSvg}/>}
       {!activeStep&&!done&&<span>{itemIndex+1}</span>}
      </span>
      <span className={`processing-step-label ${done?styles.labelDone:activeStep?styles.labelActive:isError?styles.labelError:isWarn?styles.labelWarn:''}`}>{item.label}<span className='sr-only'>{done?', complete':activeStep?', in progress':isError?', failed':isWarn?', paused':', pending'}</span></span>
     </li>;
    })}
   </ol>
  </div>
 );

 if(compact){
  return <div className={`processing-status processing-compact processing-${current}`} role='status' aria-live='polite' aria-label={`${label}${determinate?`, ${Math.round(percent)} percent complete${coverageLabel?`, ${coverageLabel}`:''}`:''}`}>
   <div className='processing-head'>
    <div className='processing-copy'>
     <strong>{label}</strong>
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
  </div>;
 }

 if(allCompleted){
  return <div className={`processing-status ${styles.processing} ${styles.processingCompleted} processing-completed`} role='status' aria-live='polite' aria-label={`Statement ready, ${PIPELINE.length} of ${PIPELINE.length} complete`}>
   <div className={styles.ribbonRow}>
    <div className={styles.ribbonLead}>
     <span className={styles.ribbonIcon} aria-hidden='true'><SuccessRingIcon/></span>
     <span className={styles.ribbonTitle}>Statement ready</span>
     <span className={styles.miniRail} aria-hidden='true'>
      {PIPELINE.map(item=><span key={item.key} className={`${styles.miniDot} ${styles.rippleDot}`}/>)}
     </span>
    </div>
    <div className={styles.ribbonTail}>
     <span className={styles.ribbonCount}>{PIPELINE.length} of {PIPELINE.length} complete</span>
     <button type='button' className={styles.toggleBtn} aria-expanded={expanded} aria-controls={detailsPanelId} onClick={()=>setExpanded(prev=>!prev)}>
      <span>{expanded?'Hide':'Details'}</span>
      <ChevronDownIcon className={`${styles.toggleChevron} ${expanded?styles.toggleChevronOpen:''}`}/>
     </button>
    </div>
   </div>
   <div id={detailsPanelId} className={`${styles.collapsible} ${expanded?styles.collapsibleOpen:''}`} aria-hidden={!expanded}>
    <div className={styles.collapsibleInner}>
     <div className={styles.collapsibleContent}>
      <p className={styles.stageSubtitle}>{supportingCopy(current,attemptCount,errorCode,expiredFromErrorCode)}</p>
      {semanticDone&&<p className={styles.semanticNote}>AI descriptions &amp; categories ready. Review suggested labels before exporting.</p>}
      {skippedCount>0&&<p className={styles.semanticNote}>{skippedCount} {skippedCount===1?'row needs':'rows need'} manual review — left untouched to keep your figures accurate.</p>}
      {renderStageList()}
      <div className='processing-facts'>
       <span>{PIPELINE.length} of {PIPELINE.length} stages complete</span>
       <span>{checkpointLabel}</span>
      </div>
     </div>
    </div>
   </div>
  </div>;
 }

 const subtitleText=semanticRunning
  ?'Extracted values are ready below while descriptions and categories finish.'
  :semanticInterrupted
   ?semanticPausedCopy
   :queued
    ?(attemptCount>1||continuationCount>0||isRecoverableAIProviderError(errorCode)
      ?'Your file and saved progress are safe. Processing will continue automatically when capacity is available. You can leave this page.'
      :'Your statement is queued for AI extraction. Progress updates automatically as each page completes.')
    :resuming
     ?'Pages already read are saved. The next batch starts automatically in a few seconds. You can leave this page.'
     :supportingCopy(current,attemptCount,errorCode,expiredFromErrorCode);

 return <div className={`processing-status ${styles.processing} ${active||semanticRunning?styles.processingActive:''} ${semanticInterrupted?styles.processingPaused:''} processing-${semanticRunning?'categorising':semanticInterrupted?'paused':current}`} role='status' aria-live='polite' aria-label={`${label}${!semanticRunning&&!semanticInterrupted&&determinate?`, ${Math.round(percent)} percent complete${coverageLabel?`, ${coverageLabel}`:''}`:''}`}>
   <div className={styles.cardHead}>
    <div className={styles.headLead}>
     <span className={`${styles.statusGlyph} ${current==='failed'?styles.statusGlyphError:halted?styles.statusGlyphWarn:''}`} aria-hidden='true'>
      {active||semanticRunning?<SpinnerArcIcon className={styles.glyphSpinner}/>:current==='failed'?<StatusGlyphIcon kind='error'/>:halted?<StatusGlyphIcon kind='warn'/>:<StatusGlyphIcon kind='queued'/>}
     </span>
     <div key={semanticRunning?'categorising':semanticInterrupted?'semantic-paused':current} className={`${styles.headCopy} ${styles.stageSwap}`}>
      <strong className={styles.stageTitle}>{label}</strong>
      <p className={styles.stageSubtitle}>{subtitleText}</p>
      {!semanticRunning&&!semanticInterrupted&&coverageLabel&&<p className={styles.stageTelemetry}>{coverageLabel}</p>}
      {!terminal&&!semanticRunning&&(pagesSavedLabel||checkpointAgeLabel||workerLabel)&&<p className={styles.stageTelemetry} aria-live='off' data-testid='processing-telemetry'>{[pagesSavedLabel,checkpointAgeLabel,workerLabel].filter(Boolean).join(' · ')}</p>}
     </div>
    </div>
    <div className={styles.headMeta}>
     <span className={styles.counter}>{queued?'Queued':step>0&&(!terminal||semanticRunning)?`Step ${step} of ${PIPELINE.length}`:halted?`${completedCount} of ${PIPELINE.length}`:checkpointLabel}</span>
     {!semanticRunning&&!semanticInterrupted&&determinate&&<b className={styles.percent}>{Math.round(percent)}%</b>}
     {active&&!semanticRunning&&<span className={styles.metaSub}>{etaLabel}</span>}
     {semanticInterrupted&&<span className={styles.metaSub}>Paused</span>}
     {current==='failed'&&<span className={styles.metaSub}>{calmFailedBadge(errorCode)}</span>}
    </div>
   </div>
   {(!terminal||semanticRunning)&&<div className={`processing-track ${!semanticRunning&&determinate?'is-determinate':'is-indeterminate'}`} role={!semanticRunning&&determinate?'progressbar':semanticRunning?'progressbar':undefined} aria-hidden={!semanticRunning&&!determinate} aria-label={semanticRunning?'Categorising transactions':determinate?'Statement processing progress':undefined} aria-valuemin={!semanticRunning&&determinate?0:undefined} aria-valuemax={!semanticRunning&&determinate?100:undefined} aria-valuenow={!semanticRunning&&determinate?Math.round(percent):undefined}>
    <span style={!semanticRunning&&determinate?{transform:`scaleX(${percent/100})`}:undefined}/>
   </div>}
   {semanticInterrupted&&skippedCount>0&&<p className={styles.semanticNote}>{skippedCount} {skippedCount===1?'row needs':'rows need'} manual review — left untouched to keep your figures accurate.</p>}
   {semanticInterrupted&&semantic?.consented&&!semantic.locked&&!semantic.retriesExhausted&&semantic.onResume&&(
    <div className={styles.semanticActionRow}>
     <button type='button' className='capsule-btn capsule-outline' onClick={semantic.onResume} disabled={semantic.pending}>
      {semantic.busy?'Resuming…':semantic.pending?'Updating…':'Continue categorising'}
     </button>
     <span className={styles.semanticActionHint}>Resumes only remaining rows without changing amounts.</span>
    </div>
   )}
   {semanticInterrupted&&semantic?.error&&<p role='alert' className='status warn' style={{margin:0}}>{semantic.error}</p>}
   {showRail&&<>
    <div className={`${styles.mobileSpotlight} ${PIPELINE.length===8?styles.mobileSpotlight8:''}`} aria-hidden='true'>
     {PIPELINE.map((item,itemIndex)=>{
      const kind=stageKind(itemIndex);
      const fillClass=kind==='active'?styles.segmentActive:kind==='warn'?styles.segmentWarn:kind==='error'?styles.segmentError:'';
      const segScale=kind==='done'?1:kind==='active'||kind==='warn'||kind==='error'?1:0;
      return <span key={item.key} className={styles.segment}><span className={`${styles.segmentFill} ${fillClass}`} style={{transform:`scaleX(${segScale})`}}/></span>;
     })}
    </div>
    <div className={styles.mobileToggleRow}>
     <span className={styles.stageTelemetry}>{queued?'Queued':step>0&&(!terminal||semanticRunning)?`${step} of ${PIPELINE.length}`:`${completedCount} of ${PIPELINE.length}`}{showAttempt?` · Attempt ${attemptCount}`:''}</span>
     <button type='button' className={styles.toggleBtn} aria-expanded={expanded} aria-controls={detailsPanelId} onClick={()=>setExpanded(prev=>!prev)}>
      <span>{expanded?'Hide stages':'View stages'}</span>
      <ChevronDownIcon className={`${styles.toggleChevron} ${expanded?styles.toggleChevronOpen:''}`}/>
     </button>
    </div>
    <div className={styles.desktopRail}>
     {renderStageList()}
    </div>
    <div id={detailsPanelId} className={`${styles.collapsible} ${expanded?styles.collapsibleOpen:''} ${styles.mobileTimeline}`} aria-hidden={!expanded}>
     <div className={styles.collapsibleInner}>
      {renderStageList()}
     </div>
    </div>
   </>}
   <div className='processing-facts'>
    <span>{semanticRunning?'Updating descriptions in the background':step>0&&!terminal?checkpointLabel:queued?checkpointLabel:''}{showAttempt?` · Attempt ${attemptCount}`:''}</span>
   </div>
  </div>;
}
