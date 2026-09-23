'use client';
import {useState} from 'react';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/browser';

export default function Upload(){
 const [file,setFile]=useState<File|null>(null),[state,setState]=useState(''),[error,setError]=useState('');
 async function submit(){
  if(!file)return;
  setState('Preparing…');setError('');
  if(file.size>25*1024*1024){setError('Maximum file size is 25 MB.');setState('');return}
  const allowed=['application/pdf','text/csv','image/jpeg','image/png'];
  const ext=file.name.toLowerCase().split('.').pop()||'';
  if(!allowed.includes(file.type)&&!['pdf','csv','jpg','jpeg','png'].includes(ext)){setError('Unsupported file type. Use PDF, CSV, JPG or PNG.');setState('');return}
  const supabase=createClient();const {data:{user}}=await supabase.auth.getUser();
  if(!user){location.href='/login';return}
  const {data:workspace}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).limit(1).single();
  if(!workspace){setError('Workspace not found');setState('');return}
  const id=crypto.randomUUID(),safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),path=workspace.id+'/'+id+'/'+safe;
  const inserted=await supabase.from('documents').insert({id,workspace_id:workspace.id,uploaded_by:user.id,storage_path:path,original_filename:file.name,mime_type:file.type||'application/octet-stream',byte_size:file.size,status:'uploaded'});
  if(inserted.error){setError(inserted.error.message);setState('');return}
  setState('Uploading…');
  const up=await supabase.storage.from('bank-statements').upload(path,file,{upsert:false,contentType:file.type||'application/octet-stream'});
  if(up.error){await supabase.from('documents').delete().eq('id',id);setError(up.error.message);setState('');return}
  const job=await supabase.from('processing_jobs').insert({document_id:id,workspace_id:workspace.id,status:'queued',idempotency_key:id}).select('id').single();
  if(job.error){
   await supabase.storage.from('bank-statements').remove([path]);
   await supabase.from('documents').delete().eq('id',id);
   setError(job.error.message);setState('');return
  }
  const queued=await supabase.from('documents').update({status:'queued'}).eq('id',id);
  if(queued.error){
   await supabase.storage.from('bank-statements').remove([path]);
   await supabase.from('documents').delete().eq('id',id);
   setError('The upload could not be queued. Nothing was kept. Please retry.');setState('');return
  }
  setState('Starting processing…');
  const response=await fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId:job.data.id})});
  if(!response.ok){setError('Upload succeeded, but processing could not be started. You can retry from the dashboard.');setState('');return}
  location.href='/dashboard';
 }
 return <main className='shell dashboard'><nav className='nav'><Link className='brand' href='/'>Bank<span>verto</span></Link><Link href='/dashboard'>Dashboard</Link></nav><div style={{maxWidth:900,margin:'60px auto'}}><div className='eyebrow'>New statement</div><h1 style={{fontSize:60,letterSpacing:'-.06em'}}>Upload securely.</h1><p className='muted'>PDF, CSV and JPG/PNG. Files are private and associated with your workspace.</p><label className='drop' style={{display:'block',marginTop:28,cursor:'pointer'}}><input type='file' accept='.pdf,.csv,.jpg,.jpeg,.png' hidden onChange={e=>setFile(e.target.files?.[0]||null)}/><h2>{file?.name||'Choose a statement'}</h2><p className='muted'>{file?'Ready to upload':'Click to browse files'}</p></label>{error&&<div className='status warn' style={{marginTop:16}}>{error}</div>}<button disabled={!file||!!state} className='btn primary' style={{marginTop:16}} onClick={submit}>{state||'Secure upload'}</button></div></main>
}