'use client';
import {PROCESSING_NOTICE_VERSION,GRID_PROCESSING_NOTICE_VERSION} from '@/lib/legal-policy';
import {isGenericTableMime} from '@/lib/statement-processing-formats';
import styles from '@/app/components/WorkspaceTasks.module.css';
import {workspaceCookieValue} from '@/lib/ca-workspace-request';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {sourceChecksum,quickSourceFingerprint,uploadMime,uploadToSignedStorageUrl} from '@/lib/upload-source';
import {inspectPdfMetadata} from '@/lib/pdf-bounded-scan';
import {deriveUploadDocumentId} from '@/lib/upload-idempotency';
import {prepareStatementUpload,uploadFailureMessage,fetchUploadState,uploadStateLabel,type UploadPreparationState} from '@/lib/upload-preparation';
import {uploadRequest,withUploadSignal} from '@/lib/upload-request';
import {UPLOAD_SESSION_ENDED,uploadResumeReference,rememberUploadResume,forgetUploadResume} from '@/lib/upload-resume';
import {createClient} from '@/lib/supabase/browser';
import {Upload as UploadIcon,FileText,FileSpreadsheet,Code2,Image as ImageIcon,ArrowRight} from 'lucide-react';
import {MAX_UPLOAD_BATCH_FILES,isSingleFilePlan,newUploadBatchLimit,parseUploadAllowance,uploadAllowanceLabel,type UploadAllowance} from '@/lib/upload-allowance';
const MAX_DIRECT_UPLOAD_FILE_BYTES = 50 * 1024 * 1024;

type Entry={key:string;file:File;password:string;passwordRequired?:boolean;totalPages?:number|null;pageRangeMode?:'all'|'custom';pageStart?:number;pageEnd?:number;accountId:string;stage:string;percent:number;id?:string;error?:string};
type Account={id:string;name:string;active:boolean};
type Workspace={id:string;workspace_type:string};
type CAWorkspace={workspace_id:string;role:string};
async function fetchAllowance(url:string,signal?:AbortSignal):Promise<UploadAllowance>{
 const response=await uploadRequest(url,{cache:'no-store'},signal,15000);
 const body:unknown=await response.json();
 const allowance=parseUploadAllowance(body);
 if(!response.ok||!allowance)throw Error('Your upload allowance could not be loaded. Retry shortly.');
 return allowance;
}
// Bounded: encryption from the header/trailer windows, page count from a 1 MiB-at-a-time scan.
async function inspectPdfClientMetadata(file:File):Promise<{pageCount:number|null;passwordRequired:boolean}>{
 return inspectPdfMetadata(file);
}
const subscribeToLocation=(listener:()=>void)=>{window.addEventListener('popstate',listener);return()=>window.removeEventListener('popstate',listener)};
const readLocation=()=>window.location.search+'\u0000'+document.cookie;
export default function Upload({caContext,embedded=false,defaultAccountId,onBusyChange}:{caContext?:{workspaceId:string;clientId:string};embedded?:boolean;defaultAccountId?:string;onBusyChange?:(busy:boolean)=>void}){
 const router=useRouter();
 const [entries,setEntries]=useState<Entry[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[accounts,setAccounts]=useState<Account[]>([]);
 useEffect(()=>{onBusyChange?.(busy)},[busy,onBusyChange]);
 const [accountsChecked,setAccountsChecked]=useState(false);
 const [processingReady,setProcessingReady]=useState(false),[readinessChecked,setReadinessChecked]=useState(false);
 const [allowanceResult,setAllowanceResult]=useState<{url:string;value:UploadAllowance}|null>(null),[allowanceError,setAllowanceError]=useState(''),[allowanceVersion,setAllowanceVersion]=useState(0);
 useEffect(()=>{const controller=new AbortController();fetch('/api/processing-readiness',{signal:controller.signal,cache:'no-store'}).then(async r=>{if(r.ok){const b=await r.json();setProcessingReady(b.ready===true)}}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setReadinessChecked(true)});return()=>controller.abort()},[]);
 const [workspaceId,setWorkspaceId]=useState(caContext?.workspaceId||'');
 const [draggingFiles,setDraggingFiles]=useState(false);
 const dragDepth=useRef(0);
 const running=useRef(false);
 const batchController=useRef<AbortController|null>(null);
 const expiredResumeIds=useRef(new Set<string>());
 useEffect(()=>{
  const logout=()=>{batchController.current?.abort();setEntries([]);setAllowanceResult(null)};
  window.addEventListener(UPLOAD_SESSION_ENDED,logout);
  return()=>{batchController.current?.abort();window.removeEventListener(UPLOAD_SESSION_ENDED,logout)};
 },[]);
 useEffect(()=>{if(!busy)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[busy]);
 // The address bar and workspace cookie are external state: read them as a snapshot (empty on the server
 // and during hydration) rather than copying them into component state from an effect.
 const locationSnapshot=useSyncExternalStore(subscribeToLocation,readLocation,()=>'');
 const clientQuery=useMemo(()=>{
  const base={caParam:false,workspaceId:caContext?.workspaceId||'',resuming:false};
  if(embedded||!locationSnapshot)return base;
  const [searchText,cookie='']=locationSnapshot.split('\u0000');
  const search=new URLSearchParams(searchText);
  return {
   caParam:search.get('ca')==='1',
   workspaceId:caContext?.workspaceId||search.get('workspaceId')||workspaceCookieValue(cookie),
   resuming:Boolean(search.get('resumeId')),
  };
 },[embedded,caContext?.workspaceId,locationSnapshot]);
 const isCA=!!caContext||(!embedded&&clientQuery.caParam);
 const requestedAccount=!isCA?defaultAccountId:null;
 const activeRequestedAccount=accounts.find(a=>a.active&&a.id===requestedAccount);
 const selectedCAWorkspace=caContext?.workspaceId||(isCA?clientQuery.workspaceId:'');
 const allowanceUrl='/api/upload/allowance'+(isCA?'?'+new URLSearchParams({scope:'ca',workspaceId:selectedCAWorkspace}):'');
 const allowance=allowanceResult?.url===allowanceUrl?allowanceResult.value:null;
 const singleFileOnly=!!allowance&&isSingleFilePlan(allowance);
 const resuming=!embedded&&clientQuery.resuming;
 useEffect(()=>{
  const controller=new AbortController();
  fetchAllowance(allowanceUrl,controller.signal).then(value=>{if(!controller.signal.aborted){setAllowanceResult({url:allowanceUrl,value});setAllowanceError('')}}).catch(()=>{if(!controller.signal.aborted){setAllowanceResult(null);setAllowanceError('Your upload allowance could not be loaded. Retry shortly.')}});
  const refresh=()=>setAllowanceVersion(version=>version+1);
  const logout=()=>controller.abort();
  window.addEventListener('focus',refresh);window.addEventListener(UPLOAD_SESSION_ENDED,logout);
  return()=>{controller.abort();window.removeEventListener('focus',refresh);window.removeEventListener(UPLOAD_SESSION_ENDED,logout)};
 },[allowanceUrl,allowanceVersion]);
 useEffect(()=>{if(isCA)return;const controller=new AbortController();fetch('/api/accounts',{signal:controller.signal,cache:'no-store'}).then(async r=>{if(r.ok){const b=await r.json();if(!controller.signal.aborted)setAccounts(b.accounts||[])}}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setAccountsChecked(true)});return()=>controller.abort()},[isCA]);
 const patch=(key:string,value:Partial<Entry>)=>setEntries(current=>{
  const index=current.findIndex(entry=>entry.key===key);
  const entry=current[index];
  if(!entry||Object.entries(value).every(([field,next])=>entry[field as keyof Entry]===next))return current;
  const next=[...current];next[index]={...entry,...value};return next;
 });
 function choose(files:FileList|File[]|null){
  if(!files||busy)return;
  if(requestedAccount&&!accountsChecked){setError('Wait for the destination account to be checked.');return;}
  if(!allowance){setError('Wait for your upload allowance to load, or retry the allowance check.');return;}
  const selected=Array.from(files);setError('');
  const next:Entry[]=[];
   for(const file of selected){
    if(file.size===0||file.size>MAX_DIRECT_UPLOAD_FILE_BYTES||!uploadMime(file.name)){setError('Choose a non-empty supported statement file, up to 50 MB.');return;}
   if([...entries,...next].some(e=>e.file.name===file.name&&e.file.size===file.size&&e.file.lastModified===file.lastModified))continue;
   next.push({key:crypto.randomUUID(),file,password:'',accountId:activeRequestedAccount?.id||'',stage:'ready',percent:0});
  }
  if(singleFileOnly&&(selected.length>1||entries.filter(entry=>entry.stage!=='queued').length+next.length>1)){setError(`Bulk upload is not included in ${allowance?.planName||'your plan'}. Upload one statement at a time, or choose a plan that includes bulk upload.`);return;}
  if(entries.length+next.length>MAX_UPLOAD_BATCH_FILES){setError(`Choose up to ${MAX_UPLOAD_BATCH_FILES} files per batch.`);return;}
  // One file may still be selected at zero balance to recover an existing upload.
  // The idempotent preparation RPC decides whether it already reserved allowance.
  const limit=newUploadBatchLimit(allowance);
  const newFiles=entries.filter(entry=>entry.stage!=='queued'&&!entry.id).length+next.length;
  if(newFiles>Math.max(1,limit)&&!resuming){setError(`Your plan has ${allowance.uploadsRemaining} uploads remaining this month. Choose up to ${limit} new files.`);return;}
  if(resuming&&entries.length+next.length>1){setError('Choose the original saved file to resume this upload.');return;}
  setEntries(current=>[...current,...next]);
  for(const entry of next){
   if(uploadMime(entry.file.name)==='application/pdf'){
    void inspectPdfClientMetadata(entry.file).then(meta=>{
     patch(entry.key,{
      totalPages:meta.pageCount,
      pageRangeMode:'all',
      pageStart:meta.pageCount?1:undefined,
      pageEnd:meta.pageCount??undefined,
      ...(meta.passwordRequired?{passwordRequired:true}:{}),
     });
    });
   }
  }
 }
 const href=(id:string)=>isCA?'/ca/documents/'+id+'?'+new URLSearchParams({workspaceId}):'/statements/'+id;
 async function submit(){
  if(running.current||!processingReady||!entries.some(e=>e.stage!=='queued'))return;
  running.current=true;setBusy(true);setError('');
  const controller=new AbortController();batchController.current=controller;const signal=controller.signal;
  try{
   const supabase=createClient();const {data:{user}}=await withUploadSignal(supabase.auth.getUser(),signal);
   if(!user){setError('Sign in again to upload these files.');return;}
   const params=new URLSearchParams(window.location.search),clientId=caContext?.clientId||params.get('clientId');
   let workspace:Workspace|null=null;
   if(isCA){
    const selectedWorkspaceId=caContext?.workspaceId||params.get('workspaceId')||workspaceCookieValue(document.cookie);
    const {data,error:workspaceError}=await withUploadSignal(supabase.rpc('get_user_ca_workspaces').abortSignal(signal),signal);
    const selected=(data as CAWorkspace[]|null)?.find(w=>w.workspace_id===selectedWorkspaceId);
    if(workspaceError||!selected||!clientId)throw Error('Select a CA workspace and client before uploading.');
    const {data:client}=await withUploadSignal(supabase.from('ca_clients').select('id').eq('id',clientId).eq('workspace_id',selected.workspace_id).eq('status','active').abortSignal(signal).maybeSingle(),signal);
    if(!client)throw Error('This client is unavailable in the selected practice.');
    workspace={id:selected.workspace_id,workspace_type:'ca'};
   }else{
    const {data,error:repairError}=await withUploadSignal(supabase.rpc('ensure_personal_workspace').abortSignal(signal),signal);
    if(repairError||!data)throw Error('Personal workspace could not be opened. Please try again.');
    workspace={id:data,workspace_type:'personal'};
   }
   setWorkspaceId(workspace.id);
   // Recheck on submission; another tab, payment or month rollover can change usage.
   const currentAllowance=await fetchAllowance(allowanceUrl,signal);
   setAllowanceResult({url:allowanceUrl,value:currentAllowance});
   for(const entry of entries.filter(e=>e.stage!=='queued')){
    signal.throwIfAborted();
    const file=entry.file,mime=uploadMime(file.name)!;let key='';let savedId=entry.id;let sourceUploaded=false;
    try{
     patch(entry.key,{stage:'preparing',error:undefined});
     // A cheap identity (size + first/last 64 KiB) keys preparation, so the transfer starts without hashing the whole file first.
     const sourceHash=await quickSourceFingerprint(file);
     const headerSlice=new Uint8Array(await file.slice(0,16).arrayBuffer());
     let headerBinary='';
     for(let i=0;i<headerSlice.length;i++)headerBinary+=String.fromCharCode(headerSlice[i]);
     const magicBytes=headerBinary?btoa(headerBinary):undefined;
     const pdfMeta=mime==='application/pdf'
      ?(entry.totalPages!==undefined
       ?{pageCount:entry.totalPages,passwordRequired:Boolean(entry.passwordRequired)}
       :await inspectPdfClientMetadata(file))
      :{pageCount:null,passwordRequired:false};
     const hasMultiPagePdf=mime==='application/pdf'&&typeof pdfMeta.pageCount==='number'&&pdfMeta.pageCount>1;
     const selectedPageStart=hasMultiPagePdf&&entry.pageRangeMode==='custom'
      ?Math.max(1,Math.min(pdfMeta.pageCount!,entry.pageStart??1))
      :1;
     const selectedPageEnd=hasMultiPagePdf&&entry.pageRangeMode==='custom'
      ?Math.max(selectedPageStart,Math.min(pdfMeta.pageCount!,entry.pageEnd??pdfMeta.pageCount!))
      :(pdfMeta.pageCount??1);
     const selectedPageCount=hasMultiPagePdf
      ?(selectedPageEnd-selectedPageStart+1)
      :pdfMeta.pageCount;
     const reference=await withUploadSignal(uploadResumeReference({userId:user.id,workspaceId:workspace.id,clientId:isCA?clientId:null,checksum:sourceHash,filename:file.name}),signal);
     key=reference.key;
     const requestedId=embedded?null:params.get('resumeId');
     const resumesExisting=Boolean(entries.length===1&&requestedId&&!expiredResumeIds.current.has(requestedId))||Boolean(entry.id);
     // Keyed uploads: (workspace_id, upload_request_id, source_hash) always yields the same document.
     const uploadRequestId=reference.id;
     let id=resumesExisting?(entries.length===1&&requestedId&&!expiredResumeIds.current.has(requestedId)?requestedId:entry.id!):await deriveUploadDocumentId(workspace.id,uploadRequestId,sourceHash);
     if(!/^[0-9a-f-]{36}$/i.test(id))id=crypto.randomUUID();
     const idempotencyKey=resumesExisting?{}:{uploadRequestId,sourceHash};
     const probe=resumesExisting?undefined:(probeSignal?:AbortSignal)=>fetchUploadState({workspaceId:workspace.id,uploadRequestId,sourceHash},probeSignal??signal);
     const onUploadState=(state:UploadPreparationState)=>patch(entry.key,{stage:state==='preparation_pending'||state==='transfer_in_progress'||state==='finalization_pending'?state:'preparing_retry'});
     signal.throwIfAborted();rememberUploadResume(key,id);
     savedId=id;
     if(mime==='application/pdf'&&pdfMeta.passwordRequired&&!entry.password.trim()){
      forgetUploadResume(key);
      savedId=undefined;
      patch(entry.key,{id:undefined,stage:'password_required',passwordRequired:true,error:undefined});
      continue;
     }
     const signedPrepare=await prepareStatementUpload(JSON.stringify({documentId:id,...idempotencyKey,workspaceId:workspace.id,fileName:file.name,mimeType:mime,fileSize:file.size,batchSize:entries.length,resuming:Boolean(entry.id||resuming),...(selectedPageCount?{pageCount:selectedPageCount}:{}),...(hasMultiPagePdf&&entry.pageRangeMode==='custom'?{pageStart:selectedPageStart,pageEnd:selectedPageEnd}:{})}),()=>patch(entry.key,{stage:'preparing_retry'}),signal,{url:'/api/upload/prepare',timeoutMs:30000,probe,onState:onUploadState});
     const signedPayload=await signedPrepare.json().catch(()=>({}));
     if(!signedPrepare.ok){
      if(signedPrepare.status===429){
       patch(entry.key,{stage:'error',error:signedPayload.error||'Upload allowance reached.'});
       setError(signedPayload.code==='monthly_page_limit_reached'
        ?(signedPayload.error||'Monthly page allowance reached. Upgrade your plan to upload this statement.')
        :'The batch paused at your upload allowance. Files already uploaded remain saved.');
       break;
      }
      throw Error(signedPayload.error||'The upload could not be prepared.');
     }
     const storagePath=typeof signedPayload.storagePath==='string'?signedPayload.storagePath:undefined;
     // The full SHA-256 is computed while the file transfers, not before it begins.
     const checksumPromise=sourceChecksum(file,signal);checksumPromise.catch(()=>undefined);
     if(signedPayload.signedUrl){
      patch(entry.key,{id,stage:'uploading',percent:0});
      await uploadToSignedStorageUrl(signedPayload.signedUrl,file,mime,percent=>patch(entry.key,{percent}),{signal});
      sourceUploaded=true;
     }
     patch(entry.key,{stage:'preparing'});
     const sha256=await checksumPromise;
     const response=await prepareStatementUpload(JSON.stringify({documentId:id,...idempotencyKey,workspaceId:workspace.id,clientId:isCA?clientId:null,...(storagePath?{storagePath}:{}),fileName:file.name,filename:file.name,mimeType:mime,fileSize:file.size,byteSize:file.size,batchSize:entries.length,sha256,processingAcknowledged:true,processingNoticeVersion:isGenericTableMime(mime)?GRID_PROCESSING_NOTICE_VERSION:PROCESSING_NOTICE_VERSION,...(!isCA&&entry.accountId?{accountId:entry.accountId}:{}),...(magicBytes?{magicBytes}:{}),...(selectedPageCount?{pageCount:selectedPageCount}:{}),...(hasMultiPagePdf&&entry.pageRangeMode==='custom'?{pageStart:selectedPageStart,pageEnd:selectedPageEnd}:{}),...(mime==='application/pdf'&&pdfMeta.passwordRequired?{passwordRequired:true,passwordProvided:Boolean(entry.password.trim())}:{}),...(mime==='application/pdf'&&entry.password.trim()?{pdfPassword:entry.password}:{})}),()=>patch(entry.key,{stage:'preparing_retry'}),signal,{probe,onState:onUploadState});
     const prepared=await response.json();
     if(!response.ok){
      if(prepared.code==='PDF_PASSWORD_REQUIRED'){
       forgetUploadResume(key);
       savedId=undefined;
       patch(entry.key,{id:undefined,stage:'password_required',passwordRequired:true,error:undefined});
       continue;
      }
      if(prepared.code==='upload_session_expired'){expiredResumeIds.current.add(id);forgetUploadResume(key);savedId=undefined;patch(entry.key,{id:undefined});}
      if(response.status===429){
       patch(entry.key,{stage:'error',error:prepared.error||'Upload allowance reached.'});
       setError(prepared.code==='statement_upload_rate_limited'
        ?'Too many new uploads. Wait a minute before retrying the remaining files.'
        :prepared.code==='monthly_page_limit_reached'
         ?(prepared.error||'Monthly page allowance reached. Upgrade your plan to upload this statement.')
         :'The batch paused at your upload allowance. Files already uploaded remain saved.');
       break;
      }
      throw Error(prepared.error||'The upload could not be prepared.');
     }
     patch(entry.key,{id});
     sourceUploaded=true;
     if(!isCA&&entry.accountId){
      const assigned=await uploadRequest('/api/documents/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({financialAccountId:entry.accountId})},signal,30000);
      if(!assigned.ok)throw Error('The file was saved, but account assignment failed. Retry this file.');
     }
     patch(entry.key,{stage:'starting'});
     const dispatch=await uploadRequest('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId:prepared.jobId,...(hasMultiPagePdf&&entry.pageRangeMode==='custom'?{pageStart:selectedPageStart,pageEnd:selectedPageEnd}:{}),...(mime==='application/pdf'&&entry.password?{password:entry.password}:{}),...(mime==='application/pdf'&&pdfMeta.passwordRequired&&!entry.password?{passwordRequired:true}:{})})},signal,60000);
     const body=await dispatch.json().catch(()=>({}));
     if(dispatch.status===429){patch(entry.key,{id,stage:'error',password:'',error:body.error||'Processing is busy. Retry this saved file shortly.'});setError('Processing is busy. The batch paused; saved files remain available. Retry the remaining files shortly.');break;}
     if(!dispatch.ok)throw Error(body.error||'The file was saved. Open it to retry processing.');
     forgetUploadResume(key);
     patch(entry.key,{stage:'queued',password:'',percent:100});
     // One document has one obvious next step: its live processing page.
     // A batch stays visible so the user can review each file&apos;s result.
     if(entries.length===1){router.push(href(id));return;}
    }catch(reason){patch(entry.key,{id:savedId,stage:signal.aborted?'cancelled':'error',password:'',error:uploadFailureMessage(reason,sourceUploaded)});if(signal.aborted)break;}
   }
  }catch(reason){setError(reason instanceof Error?reason.message:'Could not start the batch.');}
  finally{running.current=false;setBusy(false);if(batchController.current===controller)batchController.current=null;setAllowanceVersion(version=>version+1);}
 }
 const form=<section className={'upload-surface bv-operate-journey '+styles.upload} style={{display:'flex',flexDirection:'column',gap:16}}>
  {!caContext?<div className='workspace-card' style={{display:'flex',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:16}}>
   <div>
    <span className={isCA?'caldera-chip-violet':'caldera-chip-lemon'} style={{marginBottom:8}}>{isCA?'CA Practice':'Personal Finance'}</span>
    <h1 className='caldera-compact-heading'>{isCA?'Upload client statements':'Upload statements'}</h1>
    <p className='muted' style={{margin:'6px 0 0',fontSize:14}}>Import statements, identify names and review transactions before exporting.</p>
   </div>
   <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
    <Link className='capsule-btn capsule-outline' style={{height:42,padding:'8px 18px',fontSize:14}} href={isCA?'/ca/clients':'/accounts'}>{isCA?'Client Roster':'Manage Accounts'}</Link>
    <Link className='capsule-btn capsule-outline' style={{height:42,padding:'8px 18px',fontSize:14}} href={isCA?'/ca/documents':'/transactions'}>View Ledger</Link>
   </div>
  </div>:<p className='muted' style={{margin:0}}>Add statements for this client, then review the extracted records.</p>}
  <div className='workspace-card' style={{display:'flex',flexDirection:'column',gap:14}}>
  <div className={styles.intakeHeading} style={{margin:0}}><h2>Add statement files</h2><span className='workspace-pill grey'>Step 1 · Select files</span></div>
  <div className='upload-intake'>
  <label className='drop upload-drop' data-dragging={draggingFiles&&!busy&&!!allowance}
   onDragEnter={e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();if(busy||!allowance)return;dragDepth.current++;setDraggingFiles(true)}}
   onDragOver={e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();e.dataTransfer.dropEffect=busy||!allowance?'none':'copy'}}
   onDragLeave={()=>{dragDepth.current=Math.max(0,dragDepth.current-1);if(!dragDepth.current)setDraggingFiles(false)}}
   onDrop={e=>{e.preventDefault();dragDepth.current=0;setDraggingFiles(false);choose(e.dataTransfer.files)}}>
   {requestedAccount&&<p role='status'>{!accountsChecked?'Checking selected personal account…':activeRequestedAccount?'New files will be assigned to '+activeRequestedAccount.name+' by default. You can change the account before submitting.':'The selected account is unavailable. Choose an active account or assign later.'}</p>}
   <input type='file' aria-label={singleFileOnly?'Choose statement file':'Choose statement files'} aria-describedby='upload-allowance' multiple={!singleFileOnly} disabled={busy||!allowance||!!requestedAccount&&!accountsChecked} accept='.pdf,.csv,.jpg,.jpeg,.png,.ofx,.qfx,.xml,.mt940,.sta,.xlsx,.xls' onChange={e=>{choose(e.target.files);e.target.value=''}}/>
   <span className='upload-file-art' aria-hidden='true'><FileText size={38}/><FileSpreadsheet size={38}/></span>
   <strong>{draggingFiles&&!busy&&allowance?(singleFileOnly?'Release to add statement':'Release to add statements'):(singleFileOnly?'Drop your statement here':'Drop your statements here')}</strong><span className='upload-choose'><UploadIcon size={18} aria-hidden='true'/>{singleFileOnly?'Choose file':'Choose files'}</span><span className='muted' id='upload-allowance' role='status'>{allowance?uploadAllowanceLabel(allowance):allowanceError?'Upload allowance unavailable · 25 MB per file':'Checking your upload allowance…'}</span>
  </label>
  <aside className='upload-format-guide' aria-label='Supported statement formats'><h3>Accepted file formats</h3><p>Indian and international records, in the currency printed on the statement.</p><div className='upload-format-grid'>{[[FileText,'PDF','Statements'],[FileSpreadsheet,'CSV & Excel','Spreadsheets'],[Code2,'OFX / QFX','Bank exports'],[Code2,'camt.053 XML','ISO statements'],[FileText,'MT940','Bank exports'],[ImageIcon,'JPG & PNG','Statement images']].map(([Icon,label,detail])=>{const FormatIcon=Icon as typeof FileText;return <div key={String(label)}><FormatIcon size={22} aria-hidden='true'/><span><strong>{String(label)}</strong><small>{String(detail)}</small></span></div>})}</div></aside>
  </div>
  {allowance&&<p className='field-hint upload-allowance-note'>{allowance.uploadsRemaining===0?'Your monthly upload allowance is used. You can still choose an original file to resume a saved upload.':singleFileOnly?`1 statement at a time on ${allowance.planName} (bulk upload is available on plans that include it). Monthly allowances reset at the start of each UTC month.`:`Up to ${newUploadBatchLimit(allowance)} new files per batch. Monthly allowances reset at the start of each UTC month.`} <Link href={isCA?'/ca/billing?'+new URLSearchParams({workspaceId:selectedCAWorkspace}):'/billing'}>View plan &amp; usage</Link></p>}
  {allowanceError&&<p className='status warn' role='alert'>{allowanceError} <button type='button' className='btn small' onClick={()=>setAllowanceVersion(version=>version+1)}>Retry allowance check</button></p>}
  <div className='upload-route' aria-label='Statement workflow' style={{margin:'4px 0 0',borderBottom:0,paddingBottom:0}}><span><b>Upload</b> your files</span><ArrowRight size={16} aria-hidden='true'/><span><b>Review</b> names and amounts</span><ArrowRight size={16} aria-hidden='true'/><span><b>Export</b> checked records</span></div>
  </div>
  {error&&<p role='alert' className='status warn'>{error}</p>}
  <section className={styles.batchPanel} aria-labelledby='batch-heading' aria-busy={busy}><div className={styles.panelHead}><h2 id='batch-heading'>Files in this batch</h2><span>{busy?'Transfer in progress':entries.length?'Step 2 · Check files':'Step 2 · Add files first'}</span></div>
  {!entries.length&&<div className={styles.emptyBatch}><FileText size={24} aria-hidden='true'/><div><h3>No files selected</h3><p>Choose your statement files above. You can check the file names and optional account or password details before uploading.</p></div></div>}
  {entries.length>0&&<p className='batch-summary' role='status' style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}><span className='workspace-pill grey'>{entries.length} selected</span><span className='workspace-pill green'>{entries.filter(entry=>entry.stage==='queued').length} saved</span>{entries.some(entry=>entry.stage==='error'||entry.stage==='password_required')&&<span className='workspace-pill' style={{background:'rgba(234,88,12,0.12)',color:'var(--color-orange)'}}>{entries.filter(entry=>entry.stage==='error'||entry.stage==='password_required').length} need attention</span>}</p>}
  {entries.length>0&&<ol className='batch-files'>{entries.map(entry=>{
   const mime=uploadMime(entry.file.name)||'';
   const EntryIcon=mime==='application/pdf'?FileText:mime.startsWith('image/')?ImageIcon:isGenericTableMime(mime)?FileSpreadsheet:Code2;
   const statusLabel=entry.stage==='queued'?'Saved · Processing in background':entry.stage==='password_required'?'Password required':entry.stage==='cancelled'?'Transfer stopped':entry.stage==='error'?'Needs attention':entry.stage==='uploading'?`Uploading ${entry.percent}%`:entry.stage==='starting'?'Starting processing…':entry.stage==='preparing_retry'?'Reconnecting…':['preparation_pending','transfer_in_progress','finalization_pending'].includes(entry.stage)?uploadStateLabel(entry.stage as UploadPreparationState):entry.stage==='preparing'?'Preparing…':'Ready';
   const pillClass=entry.stage==='queued'?'workspace-pill green':entry.stage==='error'||entry.stage==='cancelled'||entry.stage==='password_required'?'workspace-pill':'workspace-pill grey';
   const pillStyle=entry.stage==='error'||entry.stage==='cancelled'||entry.stage==='password_required'?{background:'rgba(234,88,12,0.12)',color:'var(--color-orange)'}:['uploading','starting','preparing','preparing_retry','preparation_pending','transfer_in_progress','finalization_pending'].includes(entry.stage)?{background:'rgba(249,115,22,0.12)',color:'var(--color-orange)'}:undefined;
   return <li key={entry.key} data-stage={entry.stage}>
    <div className='batch-file-heading'>
     <div style={{display:'flex',alignItems:'center',gap:10,minWidth:0}}>
      <span style={{width:34,height:34,borderRadius:10,background:'var(--color-canvas, #f7f6f2)',border:'1px solid rgba(7,6,7,0.08)',display:'inline-flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><EntryIcon size={17} aria-hidden='true'/></span>
      <div style={{minWidth:0}}>
       <strong style={{display:'block',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{entry.file.name}</strong>
       <small className='muted' style={{fontSize:12}}>{Math.max(1,Math.round(entry.file.size/1024)).toLocaleString('en-IN')} KB</small>
      </div>
     </div>
     <span role='status' className={pillClass} style={{flexShrink:0,...pillStyle}}>{statusLabel}</span>
    </div>
    <div className='batch-file-controls'>
     {entry.stage!=='queued'&&<div style={{display:'flex',flexWrap:'wrap',alignItems:'flex-end',gap:12}}>
      {!isCA&&accounts.length>0&&<label>Account<select disabled={busy} value={entry.accountId} onChange={e=>patch(entry.key,{accountId:e.target.value})}><option value=''>Assign later</option>{accounts.filter(a=>a.active).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      {mime==='application/pdf'&&entry.stage!=='password_required'&&<label>PDF password (if needed)<input type='password' autoComplete='off' maxLength={512} disabled={busy} placeholder='Optional' value={entry.password} onChange={e=>patch(entry.key,{password:e.target.value})}/></label>}
      <button type='button' className='btn small quiet' disabled={busy} onClick={()=>setEntries(current=>current.filter(e=>e.key!==entry.key))}>Remove from batch</button>
     </div>}
     {entry.id&&<Link className='btn small' style={{marginLeft:'auto',width:'fit-content'}} href={href(entry.id)}>{entry.stage==='queued'?'Track processing →':'Open saved statement →'}</Link>}
    </div>
    {mime==='application/pdf'&&entry.stage!=='queued'&&typeof entry.totalPages==='number'&&entry.totalPages>1&&(()=>{
     const total=entry.totalPages!;
     const mode=entry.pageRangeMode==='custom'?'custom':'all';
     const pStart=Math.max(1,Math.min(total,entry.pageStart??1));
     const pEnd=Math.max(pStart,Math.min(total,entry.pageEnd??total));
     const selectedPages=mode==='custom'?(pEnd-pStart+1):total;
     return <div role='group' aria-label={'Page range for '+entry.file.name} style={{marginTop:10,padding:'8px 12px',borderRadius:10,border:'1px solid rgba(40,35,31,0.12)',background:'var(--color-canvas, #f7f6f2)',display:'flex',flexWrap:'wrap',alignItems:'center',gap:8}}>
      <button type='button' className={mode==='all'?'btn small primary':'btn small'} style={{borderRadius:8,minHeight:36}} disabled={busy} aria-pressed={mode==='all'} onClick={()=>patch(entry.key,{pageRangeMode:'all',pageStart:1,pageEnd:total})}>All pages (1–{total})</button>
      <button type='button' className={mode==='custom'?'btn small primary':'btn small'} style={{borderRadius:8,minHeight:36}} disabled={busy} aria-pressed={mode==='custom'} onClick={()=>patch(entry.key,{pageRangeMode:'custom',pageStart:pStart,pageEnd:pEnd})}>Custom range</button>
      {mode==='custom'&&<div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
       <label style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:13}}>From
        <input type='number' aria-label={'Start page for '+entry.file.name} min={1} max={total} disabled={busy} value={pStart} onChange={e=>{const v=Math.max(1,Math.min(total,parseInt(e.target.value||'1',10)||1));patch(entry.key,{pageStart:v,pageEnd:Math.max(v,pEnd)})}} style={{width:68,minHeight:36,fontSize:16,borderRadius:8,padding:'4px 8px',border:'1px solid rgba(40,35,31,0.2)',background:'#fff'}}/>
       </label>
       <label style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:13}}>To
        <input type='number' aria-label={'End page for '+entry.file.name} min={pStart} max={total} disabled={busy} value={pEnd} onChange={e=>{const v=Math.max(pStart,Math.min(total,parseInt(e.target.value||String(total),10)||total));patch(entry.key,{pageEnd:v})}} style={{width:68,minHeight:36,fontSize:16,borderRadius:8,padding:'4px 8px',border:'1px solid rgba(40,35,31,0.2)',background:'#fff'}}/>
       </label>
      </div>}
      <span className='workspace-pill grey' style={{marginLeft:'auto',fontSize:12}}>{selectedPages} {selectedPages===1?'page':'pages'} selected</span>
     </div>;
    })()}
    {entry.stage==='password_required'&&<div role='region' aria-label={'Password required for '+entry.file.name} style={{marginTop:10,padding:12,borderRadius:12,border:'1px solid rgba(252,80,0,0.3)',background:'rgba(252,80,0,0.04)',display:'flex',flexDirection:'column',gap:8}}>
     <strong style={{fontSize:14,color:'var(--color-ink, #28231f)'}}>This PDF is password-protected</strong>
     <p className='field-hint' style={{margin:0}}>No page quota was used. Common Indian bank formats: <strong>First 4 letters of name + DDMM</strong> (e.g. RAVI0408), <strong>Customer ID / CRN</strong>, or <strong>PAN in UPPERCASE</strong>.</p>
     <div style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
      <input type='password' aria-label={'PDF password for '+entry.file.name} autoComplete='off' maxLength={512} disabled={busy} placeholder='Enter PDF password' value={entry.password} onChange={e=>patch(entry.key,{password:e.target.value})} style={{flex:'1 1 200px',minHeight:44,fontSize:16,borderRadius:8,padding:'8px 12px',border:'1px solid rgba(40,35,31,0.2)',background:'#fff'}}/>
      <button type='button' className='btn small primary' disabled={busy||!entry.password.trim()} onClick={()=>void submit()} style={{minHeight:44,borderRadius:8,padding:'8px 16px'}}>Unlock &amp; retry</button>
     </div>
    </div>}
    {entry.stage==='uploading'&&<progress className='batch-progress' aria-label={'Upload progress for '+entry.file.name} max={100} value={entry.percent}/>}
    {entry.error&&<p role='alert' className='status warn'>{entry.error}</p>}
   </li>;
  })}</ol>}
  {entries.some(e=>e.stage==='queued')&&<p role='status' className='status'>File transfer complete. Processing continues on each statement page. Select <strong>Track processing</strong> to follow extraction and review the results when ready.</p>}
  {entries.some(e=>uploadMime(e.file.name)==='application/pdf'&&e.stage!=='queued')&&<p className='field-hint'>Leave passwords blank if you do not know them yet. If a PDF is locked, its saved statement page will ask for its password.</p>}
  {!processingReady&&<p role='status' className='status warn'>{readinessChecked?'Statement processing is awaiting service configuration or is temporarily unavailable. Existing records remain available for review, export and deletion. No file will be transferred or allowance used.':'Checking processing availability…'}</p>}
  {entries.some(e=>e.stage!=='queued'&&isGenericTableMime(uploadMime(e.file.name)??''))&&<p className='field-hint' role='note'>Selecting Upload &amp; process sends the selected CSV or Excel statement&apos;s decoded cells or original delimited records to Cloudflare Workers AI to interpret the transaction fields. They may contain personal identifiers, amounts and financial details. Only submit statements you are authorized to process. <Link href='/privacy#statement-processing'>Read the processing notice.</Link></p>}
  <div className={styles.batchFooter}><div className={styles.batchFooterCopy}><strong>{busy?'Transferring statements':entries.some(e=>e.stage!=='queued')?'Ready to submit selected files':entries.length?'Files transferred':'Add files to continue'}</strong><small>{processingReady?'Processing continues on each saved statement page.':'Processing availability is being checked or is unavailable.'}</small></div><div className='upload-actions'>{busy&&<button type='button' className='btn' onClick={()=>{batchController.current?.abort();setEntries(current=>current.map(entry=>({...entry,password:''})))}}>Stop transfer</button>}<button type='button' className='btn primary' disabled={busy||!processingReady||!entries.some(e=>e.stage!=='queued')} onClick={()=>void submit()}>{busy?'Uploading batch…':entries.some(e=>e.stage==='error')?'Retry & process remaining':entries.length===1?'Upload & process':'Upload & process batch'}</button>{entries.some(e=>e.stage==='queued')&&<Link className='btn' href={isCA?'/ca/documents?'+new URLSearchParams({workspaceId}):'/statements'}>View statements</Link>}</div></div>
  </section>
 </section>;
 return caContext||embedded?form:<main className='shell dashboard'>{form}</main>;
}
