'use client';
import AppNav from '../components/AppNav';
import {useState} from 'react';
import {createClient} from '@/lib/supabase/browser';
import ProcessingStatus from '../components/ProcessingStatus';

type Workspace={id:string;workspace_type:string};
type CAWorkspace={workspace_id:string;workspace_type?:string;role:string};

export default function Upload({caContext}:{caContext?:{workspaceId:string;clientId:string;requestId?:string}}){
 const [savedId,setSavedId]=useState<string|null>(null);
 const [file,setFile]=useState<File|null>(null),[stage,setStage]=useState<string|null>(null),[error,setError]=useState('');
 async function submit(){
  if(!file||stage)return;
  setStage('preparing');setError('');setSavedId(null);
  if(file.size>25*1024*1024){setError('Maximum file size is 25 MB.');setStage(null);return}
  const allowed=['application/pdf','text/csv','image/jpeg','image/png'];
  const ext=file.name.toLowerCase().split('.').pop()||'';
  if(!allowed.includes(file.type)&&!['pdf','csv','jpg','jpeg','png'].includes(ext)){setError('Unsupported file type. Use PDF, CSV, JPG or PNG.');setStage(null);return}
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
  const id=crypto.randomUUID(),safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),path=workspace.id+'/'+id+'/'+safe;
  const inserted=await supabase.from('documents').insert({id,workspace_id:workspace.id,uploaded_by:user.id,storage_path:path,original_filename:file.name,mime_type:file.type||'application/octet-stream',byte_size:file.size,status:'uploaded'});
  if(inserted.error){const message=inserted.error.message.includes('monthly_upload_limit_reached')?'Your monthly upload allowance has been reached. Check your plan or try again next month.':'This statement could not be added to your workspace. Please try again.';setError(message);setStage(null);return}
  setSavedId(id);
  if(isCA&&clientId){
   const assigned=await supabase.rpc('assign_ca_document_client',{p_document_id:id,p_client_id:clientId});
   if(assigned.error){await supabase.from('documents').delete().eq('id',id);setSavedId(null);setError('Could not associate the document with the selected client.');setStage(null);return}
  }
  setStage('uploading');
  const up=await supabase.storage.from('bank-statements').upload(path,file,{upsert:false,contentType:file.type||'application/octet-stream'});
  if(up.error){await supabase.from('documents').delete().eq('id',id);setSavedId(null);setError('The file could not be uploaded. Please try again.');setStage(null);return}
  setStage('queuing');
  const job=await supabase.from('processing_jobs').insert({document_id:id,workspace_id:workspace.id,status:'queued',idempotency_key:id}).select('id').single();
  if(job.error){
   await supabase.storage.from('bank-statements').remove([path]);
   await supabase.from('documents').delete().eq('id',id);setSavedId(null);
   setError('The statement could not be queued for processing. Please try again.');setStage(null);return
  }
  const queued=await supabase.from('documents').update({status:'queued'}).eq('id',id);
  if(queued.error){
   await supabase.storage.from('bank-statements').remove([path]);
   await supabase.from('documents').delete().eq('id',id);setSavedId(null);
   setError('The upload could not be queued. Please retry.');setStage(null);return
  }
  setStage('starting');
  const response=await fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId:job.data.id})});
  if(!response.ok){location.href=isCA?`/ca/documents?workspaceId=${encodeURIComponent(workspace.id)}&processing=pending`:'/dashboard?processing=pending';return}
  if(isCA&&requestId){await fetch('/api/ca/requests?workspaceId='+encodeURIComponent(workspace.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:requestId,status:'submitted'})})}
  location.href='/statements/'+id;
  } catch {setError('The connection was interrupted. Check your statements before uploading again.');setStage(null)}
 }
 const isCA=!!caContext||typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('ca')==='1';
 const form=<div className='upload-surface'><div className='eyebrow'>{isCA?'CA workspace / client intake':'Personal workspace / new statement'}</div>{!caContext&&<h1>{isCA?'Upload client statement.':'Upload securely.'}</h1>}<p className='muted'>PDF, CSV and JPG/PNG, up to 25 MB. Files are private and associated with your {isCA?'selected CA workspace and client.':'personal workspace'}.</p><label className='drop upload-drop'><input disabled={!!stage} type='file' accept='.pdf,.csv,.jpg,.jpeg,.png' onChange={e=>setFile(e.target.files?.[0]||null)}/><h2>{file?.name||'Choose a statement'}</h2><p className='muted'>{file?'Ready to upload':'Click to browse files'}</p></label><div className='upload-actions'>{error&&<div className='upload-error' role='alert'>{error}{savedId&&<p><a href={'/statements/'+savedId}>Check saved statement</a></p>}</div>}{stage&&<ProcessingStatus stage={stage}/>}<button type='button' disabled={!file||!!stage} className='btn primary' onClick={submit}>{stage?'Working automatically…':'Secure upload'}</button></div></div>;
 return caContext?form:<main className='shell dashboard'><AppNav />{form}</main>
}
