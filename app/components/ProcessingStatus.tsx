'use client';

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
  continuing:'continuing',awaiting_upload:'awaiting_upload',
  preparing:'uploading',uploading:'uploading',queuing:'uploading',starting:'uploading',
  queued:'uploading',dispatched:'uploading',downloading:'reading',reading:'reading',
  extracting:'extracting',normalizing:'cleaning',cleaning:'cleaning',enriching:'enriching',
  validating_transactions:'validating',validating:'validating',finalizing:'finalizing',
  completed:'completed',failed:'failed',retrying:'retrying',awaiting_input:'awaiting_input',
};

const STATUS_COPY:Record<string,string>={
  continuing:'Continuing from saved progress',awaiting_upload:'Waiting for the source file',
  uploading:'Securing your statement',reading:'Reading the document',extracting:'Extracting transaction rows',
  cleaning:'Cleaning bank noise',enriching:'Classifying transactions',validating:'Checking financial fields',
  finalizing:'Saving your transaction record',completed:'Statement ready',failed:'Processing stopped',
  retrying:'Retrying safely',awaiting_input:'Password required',
};

export function processingStage(stage?:string|null,status?:string|null){
  const raw=(stage||status||'queued').toLowerCase();
  return STAGE_ALIASES[raw]||'uploading';
}

export default function ProcessingStatus({stage,status,progress,compact=false}:{stage?:string|null;status?:string|null;progress?:number|null;compact?:boolean}){
  const current=processingStage(stage,status);
  const index=PIPELINE.findIndex(item=>item.key===current);
  const terminal=current==='completed'||current==='failed'||current==='awaiting_input';
  const safeProgress=Math.max(0,Math.min(100,Number(progress||0)));
  const determinate=typeof progress==='number'&&Number.isFinite(progress)&&(
    current==='completed'&&safeProgress===100||current==='extracting'&&safeProgress>=20&&safeProgress<=50
  );
  const label=STATUS_COPY[current]||'Processing statement';

  return <div className={`processing-status ${compact?'processing-compact':''} processing-${current}`} role='status' aria-live='polite' aria-label={`${label}${determinate?`, ${safeProgress} percent complete`:''}`}>
    <div className='processing-head'>
      <span className='processing-indicator' aria-hidden='true'><i/><i/><i/></span>
      <span><strong>{label}</strong>{!compact&&<small>{terminal?(current==='completed'?'Your transactions are ready to review.':current==='failed'?'Your file is safe. Retry when ready.':'Enter the statement password to continue.'):'This updates from the processing service automatically.'}</small>}</span>
      {determinate&&<b>{Math.round(safeProgress)}%</b>}
    </div>
    <div className={`processing-track ${determinate?'is-determinate':'is-indeterminate'}`} aria-hidden='true'>
      <span style={determinate?{transform:`scaleX(${safeProgress/100})`}:undefined}/>
    </div>
    {!compact&&!terminal&&<ol className='processing-stages' aria-label='Processing stages'>
      {PIPELINE.map((item,itemIndex)=><li key={item.key} className={item.key===current?'active':itemIndex<index?'done':''}><i aria-hidden='true'/><span>{item.label}</span></li>)}
    </ol>}
  </div>;
}
