'use client';
import AppNav from '../components/AppNav';
import {useRef,useState} from 'react';
import {sourceChecksum,transferSource,uploadMime} from '@/lib/upload-source';
import {createClient} from '@/lib/supabase/browser';
import ProcessingStatus from '../components/ProcessingStatus';

type Workspace={id:string;workspace_type:string};
type CAWorkspace={workspace_id:string;workspace_type?:string;role:string};

export default function Upload({caContext}:{caContext?:{workspaceId:string;clientId:string;requestId?:string}}){
 const reservation=useRef<{key:string;id:string}|null>(null);
 const [password,setPassword]=useState('');
 const [transferPercent,setTransferPercent]=useState(0);
 const [savedId,setSavedId]=useState<string|null>(null);
 const [file,setFile]=useState<File|null>(null),[stage,setStage]=useState<string|null>(null),[error,setError]=useState('');
 async function submit(){
  if(!file||stage)return;
  setStage('preparing');setError('');setSavedId(null);
  if(file.size===0){setError('Choose a non-empty statement.');setStage(null);return}
  if(file.size>25*1024*1024){setError('Maximum file size is 25 MB.');setStage(null);return}
  const mime=uploadMime(file.name);
  if(!mime){setError('Unsupported file type. Use PDF, CSV, JPG or PNG.');setStage(null);return}
  try {
  const supabase=createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){location.href='/login';return}
  const params=new URLSearchParams(window.location.search),isCA=!!caContext||params.get('ca')==='1',clientId=caContext?.clientId||params.get('clientId'),requestId=caContext?.requestId||params.get('requestId'),selectedWorkspaceId=caContext?.workspaceId||params.get('workspaceId')||decodeURIComponent(document.cookie.match(/(?:^|; )bankverto_ca_workspace=([^;]*)/)?.[1]||'');
  let workspace:Workspace|null=null;
  if(isCA){
   const {data:workspaces,error:workspaceError}=await supabase.rpc('get_user_ca_workspaces');
   if(workspaceError){setError('Could not resolve CA workspace.');setStage(null);return}
   const caWorkspace=(workspaces as CAWorkspace[]|null)?.find(w=>w.workspace_id===selectedWorkspaceId)||null;
   if(!caWorkspace){setError('Select a CA workspace before uploading.');setStage(null);return}
   if(!clientId){setError('Select a client before uploading.');setStage(null);return}
   if(requestId){const {data:request}=await supabase.from('ca_document_requests').select('id,status').eq('id',requestId).eq('client_id',clientId).eq('workspace_id',caWorkspace.workspace_id).in('status',['open','submitted']).maybeSingle();if(!request){setError('This document request is not available.');setStage(null);return}}
   const {data:client}=await supabase.from('ca_clients').select('id').eq('id',clientId).eq('workspace_id',caWorkspace.workspace_id).eq('status','active').maybeSingle();
   if(!client){setError('Client not found or you are not assigned to this client.');setStage(null);return}
   workspace={id:caWorkspace.workspace_id,workspace_type:'ca'};
  } else {
   const {data:personal}=await supabase.from('workspaces').select('id,workspace_type').eq('owner_id',user.id).eq('workspace_type','personal').order('created_at',{ascending:true}).limit(1).maybeSingle();
   if(!personal){const {data:repaired,error:repairError}=await supabase.rpc('ensure_personal_workspace');if(repairError||!repaired){setError('Personal workspace could not be opened. Please try again.');setStage(null);return}workspace={id:repaired,workspace_type:'personal'}}else workspace=personal;
  }
  const sha256=await sourceChecksum(file);
  const key=`bankverto-upload:${user.id}:${workspace.id}:${clientId||''}:${requestId||''}:${sha256}:${file.name}`;
  let id=params.get('resumeId')||(reservation.current?.key===key?reservation.current.id:'');
  try {id=id||localStorage.getItem(key)||''} catch {}
  if(!/^[0-9a-f-]{36}$/i.test(id))id=crypto.randomUUID();
  reservation.current={key,id};
  try {localStorage.setItem(key,id)} catch {}
  setStage('queuing');
  const response=await fetch('/api/upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   documentId:id,workspaceId:workspace.id,clientId:isCA?clientId:null,requestId:isCA?requestId:null,
   filename:file.name,mimeType:mime,byteSize:file.size,sha256,
  })});
  const prepared=await response.json();
  if(!response.ok){
   if(prepared.documentId)setSavedId(prepared.documentId);
   if(prepared.code==='upload_session_expired'){try{localStorage.removeItem(key)}catch{};reservation.current=null}
   throw Error(prepared.error||'The upload could not be prepared. Please retry.');
  }
  setSavedId(id);
  if(!prepared.uploaded){
   setStage('uploading');setTransferPercent(0);
   await transferSource(supabase,file,prepared.storagePath,mime,setTransferPercent);
  }
  setStage('starting');
  const dispatch=await fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId:prepared.jobId,...(mime==='application/pdf'&&password?{password}:{})})});
  const dispatchBody=await dispatch.json().catch(()=>({}));
  if(!dispatch.ok){
   setSavedId(id);
   throw Error(dispatchBody.error||'The statement was uploaded but processing could not start yet. Open the saved statement and retry.');
  }
  try {localStorage.removeItem(key)} catch {}
  reservation.current=null;setPassword('');
  location.href='/statements/'+id;
  } catch(e) {setError(e instanceof Error?e.message:'The connection was interrupted. Retry with the same file to resume.');setStage(null)}
 }
 const isCA=!!caContext||typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('ca')==='1';
 const form=<div className='upload-surface'><div className='eyebrow'>{isCA?'CA workspace / client intake':'Personal workspace / new statement'}</div>{!caContext&&<h1>{isCA?'Upload client statement.':'Upload a statement'}</h1>}<span className='upload-format-pill'>PDF · CSV · JPG · PNG · 25MB MAX</span><p className='muted'>Files are private and associated with your {isCA?'selected CA workspace and client':'personal workspace'}.</p><label className='drop upload-drop'><input disabled={!!stage} type='file' accept='.pdf,.csv,.jpg,.jpeg,.png' onChange={e=>{setFile(e.target.files?.[0]||null);setPassword('')}}/><h2>{file?.name||'Choose a statement'}</h2><p className='muted'>{file?'Ready to upload':'Click to browse files'}</p></label>{file&&uploadMime(file.name)==='application/pdf'&&<div className='upload-password'><label>PDF password (if needed)<input type='password' autoComplete='off' maxLength={512} disabled={!!stage} value={password} onChange={e=>setPassword(e.target.value)} aria-describedby='pdf-password-help'/></label><p id='pdf-password-help' className='field-hint'>You can leave this blank. If the PDF is locked, we will ask for its password after upload.</p></div>}<ol className='upload-pipeline' aria-label='Statement processing pipeline'><li className={stage==='preparing'||stage==='uploading'||stage==='queuing'?'active':''}><b>01</b><span>TRANSFER</span></li><li className={stage==='starting'?'active':''}><b>02</b><span>READ & EXTRACT</span></li><li><b>03</b><span>CLEAN DESCRIPTIONS</span></li><li><b>04</b><span>IDENTIFY NAMES</span></li><li><b>05</b><span>CHECK & SAVE</span></li></ol><div className='upload-actions'>{error&&<div className='upload-error' role='alert'>{error}{savedId&&<p><a href={'/statements/'+savedId}>Check saved statement</a></p>}</div>}{stage&&<ProcessingStatus stage={stage}/>}{stage==='uploading'&&<p role='status'>Uploaded {transferPercent}% · Keep this tab open until the transfer finishes. Processing continues automatically afterward.</p>}<button type='button' disabled={!file||!!stage} className='btn primary' onClick={submit}>{stage?'Uploading…':'Upload statement'}</button></div></div>;
 return caContext?form:<main className='shell dashboard'><AppNav />{form}</main>
}

