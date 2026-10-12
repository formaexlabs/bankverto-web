'use client';
import {PROCESSING_NOTICE_VERSION} from '@/lib/legal-policy';
import PageHeader from '@/app/components/PageHeader';
import {workspaceCookieValue} from '@/lib/ca-workspace-request';
import AppNav from '../components/AppNav';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect,useRef,useState} from 'react';
import {sourceChecksum,transferSource,uploadMime} from '@/lib/upload-source';
import {prepareStatementUpload,uploadFailureMessage} from '@/lib/upload-preparation';
import {createClient} from '@/lib/supabase/browser';

type Entry={key:string;file:File;password:string;accountId:string;stage:string;percent:number;id?:string;error?:string};
type Account={id:string;name:string;active:boolean};
type Workspace={id:string;workspace_type:string};
type CAWorkspace={workspace_id:string;role:string};
const MAX_FILES=30;
export default function Upload({caContext}:{caContext?:{workspaceId:string;clientId:string}}){
 const router=useRouter();
 const [entries,setEntries]=useState<Entry[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[accounts,setAccounts]=useState<Account[]>([]),[acknowledged,setAcknowledged]=useState(false);
 const [processingReady,setProcessingReady]=useState(false),[readinessChecked,setReadinessChecked]=useState(false);
 useEffect(()=>{const controller=new AbortController();fetch('/api/processing-readiness',{signal:controller.signal,cache:'no-store'}).then(async r=>{if(r.ok){const b=await r.json();setProcessingReady(b.ready===true)}}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setReadinessChecked(true)});return()=>controller.abort()},[]);
 const [workspaceId,setWorkspaceId]=useState(caContext?.workspaceId||'');
 const running=useRef(false);
 useEffect(()=>{if(!busy)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[busy]);
 const isCA=!!caContext||typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('ca')==='1';
 useEffect(()=>{if(isCA)return;const controller=new AbortController();fetch('/api/accounts',{signal:controller.signal,cache:'no-store'}).then(async r=>{if(r.ok){const b=await r.json();setAccounts(b.accounts||[])}}).catch(()=>{});return()=>controller.abort()},[isCA]);
 const patch=(key:string,value:Partial<Entry>)=>setEntries(current=>current.map(e=>e.key===key?{...e,...value}:e));
 function choose(files:FileList|File[]|null){
  if(!files||busy)return;
  const selected=Array.from(files);setError('');
  if(entries.length+selected.length>MAX_FILES){setError('Choose up to 30 files per batch.');return;}
  const next:Entry[]=[];
  for(const file of selected){
   if(file.size===0||file.size>25*1024*1024||!uploadMime(file.name)){setError('Each file must be a non-empty PDF, CSV, JPG or PNG, up to 25 MB.');return;}
   if([...entries,...next].some(e=>e.file.name===file.name&&e.file.size===file.size&&e.file.lastModified===file.lastModified))continue;
   next.push({key:crypto.randomUUID(),file,password:'',accountId:'',stage:'ready',percent:0});
  }
  setEntries(current=>[...current,...next]);
 }
 const href=(id:string)=>isCA?'/ca/documents/'+id+'?'+new URLSearchParams({workspaceId}):'/statements/'+id;
 async function submit(){
  if(running.current||!processingReady||!acknowledged||!entries.some(e=>e.stage!=='queued'))return;
  running.current=true;setBusy(true);setError('');
  try{
   const supabase=createClient();const {data:{user}}=await supabase.auth.getUser();
   if(!user){setError('Sign in again to upload these files.');return;}
   const params=new URLSearchParams(window.location.search),clientId=caContext?.clientId||params.get('clientId');
   let workspace:Workspace|null=null;
   if(isCA){
    const selectedWorkspaceId=caContext?.workspaceId||params.get('workspaceId')||workspaceCookieValue(document.cookie);
    const {data,error:workspaceError}=await supabase.rpc('get_user_ca_workspaces');
    const selected=(data as CAWorkspace[]|null)?.find(w=>w.workspace_id===selectedWorkspaceId);
    if(workspaceError||!selected||!clientId)throw Error('Select a CA workspace and client before uploading.');
    const {data:client}=await supabase.from('ca_clients').select('id').eq('id',clientId).eq('workspace_id',selected.workspace_id).eq('status','active').maybeSingle();
    if(!client)throw Error('This client is unavailable in the selected practice.');
    workspace={id:selected.workspace_id,workspace_type:'ca'};
   }else{
    const {data,error:repairError}=await supabase.rpc('ensure_personal_workspace');
    if(repairError||!data)throw Error('Personal workspace could not be opened. Please try again.');
    workspace={id:data,workspace_type:'personal'};
   }
   setWorkspaceId(workspace.id);
   for(const entry of entries.filter(e=>e.stage!=='queued')){
    const file=entry.file,mime=uploadMime(file.name)!;let key='';let savedId=entry.id;let sourceUploaded=false;
    try{
     patch(entry.key,{stage:'preparing',error:undefined});
     const sha256=await sourceChecksum(file);
     key=`bankverto-upload:${user.id}:${workspace.id}:${isCA?clientId||'':''}::${sha256}:${file.name}`;
     // This is a resume reference, not a stored password or statement payload.
     let id=entries.length===1?params.get('resumeId')||entry.id||'':entry.id||'';
     try{id=id||localStorage.getItem(key)||''}catch{}
     if(!/^[0-9a-f-]{36}$/i.test(id))id=crypto.randomUUID();
     try{localStorage.setItem(key,id)}catch{}
     savedId=id;
     const response=await prepareStatementUpload(JSON.stringify({documentId:id,workspaceId:workspace.id,clientId:isCA?clientId:null,filename:file.name,mimeType:mime,byteSize:file.size,sha256,processingAcknowledged:acknowledged,processingNoticeVersion:PROCESSING_NOTICE_VERSION}),()=>patch(entry.key,{stage:'preparing_retry'}));
     const prepared=await response.json();
     if(!response.ok){
      if(prepared.code==='upload_session_expired'){try{localStorage.removeItem(key)}catch{};savedId=undefined;patch(entry.key,{id:undefined});}
      if(response.status===429){patch(entry.key,{stage:'error',error:prepared.error||'Upload allowance reached.'});setError('The batch paused at your upload allowance. Files already uploaded remain saved.');break;}
      throw Error(prepared.error||'The upload could not be prepared.');
     }
     patch(entry.key,{id});
     if(!prepared.uploaded){patch(entry.key,{stage:'uploading',percent:0});await transferSource(supabase,file,prepared.storagePath,mime,percent=>patch(entry.key,{percent}));}
     sourceUploaded=true;
     if(!isCA&&entry.accountId){
      const assigned=await fetch('/api/documents/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({financialAccountId:entry.accountId})});
      if(!assigned.ok)throw Error('The file was saved, but account assignment failed. Retry this file.');
     }
     patch(entry.key,{stage:'starting'});
     const dispatch=await fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId:prepared.jobId,...(mime==='application/pdf'&&entry.password?{password:entry.password}:{})}),signal:AbortSignal.timeout(60000)});
     const body=await dispatch.json().catch(()=>({}));
     if(dispatch.status===429){patch(entry.key,{id,stage:'error',password:'',error:body.error||'Processing is busy. Retry this saved file shortly.'});setError('Processing is busy. The batch paused; saved files remain available. Retry the remaining files shortly.');break;}
     if(!dispatch.ok)throw Error(body.error||'The file was saved. Open it to retry processing.');
     try{localStorage.removeItem(key)}catch{}
     patch(entry.key,{stage:'queued',password:'',percent:100});
     // One document has one obvious next step: its live processing page.
     // A batch stays visible so the user can review each file's result.
     if(entries.length===1){router.push(href(id));return;}
    }catch(reason){patch(entry.key,{id:savedId,stage:'error',password:'',error:uploadFailureMessage(reason,sourceUploaded)});}
   }
  }catch(reason){setError(reason instanceof Error?reason.message:'Could not start the batch.');}
  finally{running.current=false;setBusy(false);}
 }
 const form=<section className='upload-surface'>
  {!caContext?<PageHeader><div><h1>{isCA?'Upload client statements':'Upload statements'}</h1><p className='muted'>Choose up to 30 files. Each file uses your normal upload and page allowance. Processing continues in the background after transfer to read transactions, identify names and flag uncertain rows for review.</p></div></PageHeader>:<p className='muted'>Choose up to 30 files. Each file uses your normal upload and page allowance. Processing continues in the background after transfer to read transactions, identify names and flag uncertain rows for review.</p>}
  <label className='drop upload-drop' onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files)}}>
   <input type='file' multiple disabled={busy} accept='.pdf,.csv,.jpg,.jpeg,.png' onChange={e=>{choose(e.target.files);e.target.value=''}}/>
   <strong>Choose statements or drop files here</strong><span className='muted'>PDF, CSV, JPG or PNG · 25 MB per file</span>
  </label>
  {error&&<p role='alert' className='status warn'>{error}</p>}
  {entries.length>0&&<p className='batch-summary' role='status'><span>{entries.length} selected</span><span>{entries.filter(entry=>entry.stage==='queued').length} saved</span><span>{entries.filter(entry=>entry.stage==='error').length} need attention</span></p>}
  {entries.length>0&&<ol className='batch-files'>{entries.map(entry=><li key={entry.key}>
   <div className='batch-file-heading'><strong>{entry.file.name}</strong><span role='status'>{entry.stage==='queued'?'Saved; processing in background':entry.stage==='error'?'Needs attention':entry.stage==='uploading'?`Uploading ${entry.percent}%`:entry.stage==='starting'?'Starting processing':entry.stage==='preparing_retry'?'Reconnecting to resume preparation':entry.stage==='preparing'?'Preparing':'Ready'}</span></div>
   {entry.stage!=='queued'&&<div className='batch-file-controls'>
    {!isCA&&accounts.length>0&&<label>Account<select disabled={busy} value={entry.accountId} onChange={e=>patch(entry.key,{accountId:e.target.value})}><option value=''>Assign later</option>{accounts.filter(a=>a.active).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
    {uploadMime(entry.file.name)==='application/pdf'&&<label>PDF password (if needed)<input type='password' autoComplete='off' maxLength={512} disabled={busy} value={entry.password} onChange={e=>patch(entry.key,{password:e.target.value})}/></label>}
    <button type='button' className='btn small quiet' disabled={busy} onClick={()=>setEntries(current=>current.filter(e=>e.key!==entry.key))}>Remove from batch</button>
   </div>}
   {entry.stage==='uploading'&&<progress className='batch-progress' aria-label={'Upload progress for '+entry.file.name} max={100} value={entry.percent}/>}
   {entry.error&&<p role='alert' className='status warn'>{entry.error}</p>}
   {entry.id&&<Link className='btn small' href={href(entry.id)}>{entry.stage==='queued'?'Track processing →':'Open saved statement →'}</Link>}
  </li>)}</ol>}
  {entries.some(e=>e.stage==='queued')&&<p role='status' className='status'>File transfer complete. Processing continues on each statement page. Select <strong>Track processing</strong> to follow extraction and review the results when ready.</p>}
  {entries.some(e=>uploadMime(e.file.name)==='application/pdf'&&e.stage!=='queued')&&<p className='field-hint'>Leave passwords blank if you do not know them yet. If a PDF is locked, its saved statement page will ask for its password.</p>}
  {!processingReady&&<p role='status' className='status warn'>{readinessChecked?'Statement processing is awaiting service configuration or is temporarily unavailable. Existing records remain available for review, export and deletion. No file will be transferred or allowance used.':'Checking processing availability…'}</p>}
  <div className='processing-notice'><p>Bankverto reads your file and sends transaction descriptions to Cloudflare Workers AI for name and category enrichment. Long references are redacted, but names and other personal information may remain. Some providers process information outside India. Results need review against the source.</p><label className='consent-field'><input type='checkbox' checked={acknowledged} disabled={busy} onChange={e=>setAcknowledged(e.target.checked)}/><span>{isCA?'I have the necessary client authority to upload these documents and request this processing under the ':'I am authorised to upload these documents and request this processing under the '}<Link href='/privacy' target='_blank'>Privacy Policy</Link>.</span></label></div>
  <div className='upload-actions'><button type='button' className='btn primary' disabled={busy||!processingReady||!acknowledged||!entries.some(e=>e.stage!=='queued')} onClick={()=>void submit()}>{busy?'Uploading batch…':entries.some(e=>e.stage==='error')?'Retry remaining files':entries.length===1?'Upload statement':'Upload batch'}</button>{entries.some(e=>e.stage==='queued')&&<Link className='btn' href={isCA?'/ca/documents?'+new URLSearchParams({workspaceId}):'/statements'}>View statements</Link>}</div>
 </section>;
 return caContext?form:<main className='shell dashboard'><AppNav/>{form}</main>;
}
