'use client';

import {isRecoverableAIProviderError} from '@/lib/processing-errors';

const PIPELINE = [
  {key:'uploading',label:'Uploading'},
  {key:'reading',label:'Reading'},
  {key:'extracting',label:'Extracting'},
  {key:'cleaning',label:'Cleaning'},
  {key:'enriching',label:'Enriching'},
  {key:'validating',label:'Validating'},
  {key:'finalizing',label:'Finalizing'},
] as const;

const STAGE_ALIASES:Record<string,string>={
  awaiting_upload:'awaiting_upload',
  preparing:'uploading',uploading:'uploading',queuing:'uploading',starting:'uploading',queued:'uploading',
  dispatched:'uploading',downloading:'reading',reading:'reading',
  extracting:'extracting',normalizing:'cleaning',cleaning:'cleaning',
  enriching:'enriching',validating_transactions:'validating',validating:'validating',
  finalizing:'finalizing',completed:'completed',failed:'failed',awaiting_input:'awaiting_input',
  worker_claimed:'resume',continuing:'resume',retrying:'resume',
};

const STATUS_COPY:Record<string,string>={
  awaiting_upload:'Waiting for the source file',
  uploading:'Securing your statement',
  reading:'Reading the document',
  extracting:'Extracting transaction rows',
  cleaning:'Cleaning statement narration',
  enriching:'Classifying transactions',
  validating:'Checking financial fields',
  finalizing:'Saving your transaction record',
  completed:'Statement ready',
  failed:'Processing needs attention',
  awaiting_input:'Password required',
};

function stageFromProgress(progress:number){
  if(progress>=90)return 'finalizing';
  if(progress>=80)return 'validating';
  if(progress>=60)return 'enriching';
  if(progress>=50)return 'cleaning';
  if(progress>=20)return 'extracting';
  if(progress>=10)return 'reading';
  return 'uploading';
}

export function processingStage(stage?:string|null,status?:string|null,progress?:number|null){
  const raw=(stage||status||'queued').toLowerCase();
  const mapped=STAGE_ALIASES[raw]||raw;
  if(mapped==='resume')return stageFromProgress(Math.max(0,Math.min(100,Number(progress||0))));
  if(PIPELINE.some(item=>item.key===mapped)||['completed','failed','awaiting_input','awaiting_upload'].includes(mapped))return mapped;
  return stageFromProgress(Math.max(0,Math.min(100,Number(progress||0))));
}

function supportingCopy(current:string,attempts:number,errorCode?:string|null){
  if(current==='completed')return 'Your transactions are ready to review.';
  if(current==='failed'){
    if(errorCode==='processing_contract_error')return 'The service could not save the processed output. Retry after the service update.';
    if(errorCode==='platform_schema_recovered')return 'The service issue was fixed. Retry to continue from saved progress.';
    if(errorCode==='enrichment_upgrade_available')return 'A newer AI enrichment pass is ready. Refreshing human-readable names and transaction meaning from the saved statement.';
    if(isRecoverableAIProviderError(errorCode))return 'Extraction is saved. AI enrichment can resume from its saved checkpoint when the provider is reachable.';
    return 'Your source file is safe. Retry when ready.';
  }
  if(current==='awaiting_input')return 'Enter the statement password to continue.';
  if(current==='awaiting_upload')return 'Processing starts automatically after the source file finishes uploading.';
  if(attempts>1)return 'Recovered from a temporary issue and continuing from saved progress.';
  return 'Progress updates automatically while the processing service works.';
}

export default function ProcessingStatus({
  stage,status,progress,attempts=1,errorCode,compact=false,
}:{
  stage?:string|null;
  status?:string|null;
  progress?:number|null;
  attempts?:number|null;
  errorCode?:string|null;
  compact?:boolean;
}){
  const safeProgress=Math.max(0,Math.min(100,Number(progress||0)));
  const current=processingStage(stage,status,safeProgress);
  const index=PIPELINE.findIndex(item=>item.key===current);
  const terminal=['completed','failed','awaiting_input'].includes(current);
  const determinate=Number.isFinite(safeProgress)&&safeProgress>0&&current!=='awaiting_upload';
  const label=STATUS_COPY[current]||'Processing statement';
  const attemptCount=Math.max(1,Number(attempts||1));
  const step=index>=0?index+1:current==='completed'?PIPELINE.length:0;
  const percent=current==='completed'?100:current==='failed'?Math.min(99,safeProgress):safeProgress;

  return <div className={`processing-status ${compact?'processing-compact':''} processing-${current}`} role='status' aria-live='polite' aria-label={`${label}${determinate?`, ${Math.round(percent)} percent complete`:''}`}>
    <div className='processing-head'>
      <span className='processing-indicator' aria-hidden='true'><i/><i/><i/></span>
      <span className='processing-copy'>
        <strong>{label}</strong>
        {!compact&&<small>{supportingCopy(current,attemptCount,errorCode)}</small>}
      </span>
      <span className='processing-meta'>
        {determinate&&<b>{Math.round(percent)}%</b>}
        {!compact&&step>0&&!terminal&&<small>Step {step} of {PIPELINE.length}{attemptCount>1?` · Attempt ${attemptCount} of 5`:''}</small>}
      </span>
    </div>
    <div className={`processing-track ${determinate?'is-determinate':'is-indeterminate'}`} aria-hidden='true'>
      <span style={determinate?{width:`${percent}%`}:undefined}/>
    </div>
    {!compact&&!terminal&&current!=='awaiting_upload'&&<ol className='processing-stages' aria-label='Processing stages'>
      {PIPELINE.map((item,itemIndex)=><li key={item.key} className={item.key===current?'active':itemIndex<index?'done':''}>
        <span className='processing-step-number'>{itemIndex+1}</span>
        <span className='processing-step-label'>{item.label}</span>
      </li>)}
    </ol>}
  </div>;
}
