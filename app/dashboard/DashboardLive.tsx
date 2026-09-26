'use client';

import {useEffect, useRef, useState} from 'react';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/browser';

type Doc={id:string;original_filename:string;status:string;created_at:string};
type Job={id:string;document_id:string;status:string;progress:number;stage:string|null;error_code:string|null;error_message:string|null};
const friendlyError=(j:Job)=>j.error_message||({password_required:'This statement needs its PDF password.',invalid_password:'The password was not accepted. Try again.',file_too_large:'The file is too large.',quota_exceeded:'Your plan quota has been reached.'}[j.error_code||'']||'Processing could not be completed.');

export default function DashboardLive({initialDocs,workspaceId}:{initialDocs:Doc[];workspaceId:string}){
  const [docs,setDocs]=useState(initialDocs);
  const [jobs,setJobs]=useState<Record<string,Job>>({});
  const [passwordJob,setPasswordJob]=useState<string|null>(null);
  const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [actionError,setActionError]=useState('');
  const autoDispatched=useRef(new Set<string>());
  const supabase=createClient();

  async function refresh(){
    const {data:{user}}=await supabase.auth.getUser();
    if(!user||!workspaceId)return;
    const {data}=await supabase.from('documents').select('id,original_filename,status,created_at').eq('workspace_id',workspaceId).order('created_at',{ascending:false}).limit(10);
    if(data)setDocs(data as Doc[]);
    const ids=(data||[]).map(d=>d.id);
    if(!ids.length)return;
    const {data:jobRows}=await supabase.from('processing_jobs').select('id,document_id,status,progress,stage,error_code,error_message').in('document_id',ids);
    if(jobRows)setJobs(Object.fromEntries((jobRows as Job[]).map((j:Job)=>[j.document_id,j])));
  }

  useEffect(()=>{refresh();const timer=setInterval(refresh,3000);return()=>clearInterval(timer)},[workspaceId]);

  useEffect(()=>{
    Object.values(jobs).filter(j=>j.status==='queued'&&j.progress===0&&!autoDispatched.current.has(j.id)).forEach(j=>{
      autoDispatched.current.add(j.id);
      fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId:j.id})})
        .then(async r=>{if(!r.ok){const data=await r.json().catch(()=>({}));throw new Error(data.error||'Automatic processing could not be started.')}})
        .catch(e=>setActionError(e instanceof Error?e.message:'Automatic processing could not be started.'));
    });
  },[jobs]);

  async function retryJob(jobId:string){
    setBusy(true);setActionError('');
    try{
      const r=await fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId})});
      if(!r.ok){const data=await r.json().catch(()=>({}));throw new Error(data.error||'Processing could not be started. Please try again.');}
      await refresh();
    }catch(e){setActionError(e instanceof Error?e.message:'Retry failed')}finally{setBusy(false)}
  }

  async function deleteDocument(documentId:string){
    if(!confirm('Delete this statement and its processed transactions? This cannot be undone.'))return;
    setBusy(true);setActionError('');
    try{
      const r=await fetch('/api/documents/'+documentId,{method:'DELETE'});
      if(!r.ok)throw new Error('Delete failed');
      await refresh();
    }catch(e){setActionError(e instanceof Error?e.message:'Delete failed')}finally{setBusy(false)}
  }

  async function submitPassword(){
    if(!passwordJob||!password)return;
    const job=jobs[passwordJob];
    if(!job)return;
    setBusy(true);setActionError('');
    try{
      const r=await fetch('/api/process',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId:job.id,password})});
      if(!r.ok)throw new Error('Processing request failed');
      setPassword('');
      setPasswordJob(null);
      await refresh();
    }catch(e){setActionError(e instanceof Error?e.message:'Processing request failed')}finally{setBusy(false)}
  }

  return <section className='card' style={{marginTop:18}}>
    <div className='section-head'><div><h2>Recent statements</h2><p className='muted'>Processing status updates automatically.</p></div><button className='btn' onClick={refresh}>Refresh</button></div>
    {actionError&&<div className='status warn' style={{marginBottom:12}}>{actionError}</div>}
    {docs.length?<table className='table'><thead><tr><th>File</th><th>Status</th><th>Progress</th><th>Created</th><th></th></tr></thead><tbody>
      {docs.map(d=>{const j=jobs[d.id];const awaiting=d.status==='awaiting_input'||j?.status==='awaiting_input';return <tr key={d.id}>
        <td><Link href={'/statements/'+d.id}>{d.original_filename}</Link>{d.status==='completed'&&<div className='muted' style={{fontSize:12,marginTop:4}}>Ready to review & export</div>}</td>
        <td><span className={'status '+(d.status==='completed'?'ok':awaiting?'warn':(d.status==='failed'||j?.status==='failed')?'warn':'')}>{d.status}</span>{j?.stage&&<div className='muted' style={{fontSize:12,marginTop:5}}>{j.stage}</div>}{(d.status==='failed'||j?.status==='failed')&&<div className='error' style={{fontSize:12,marginTop:5}}>{j?friendlyError(j):'Processing failed.'}</div>}</td>
        <td style={{minWidth:150}}>{j?<><div className='progress'><span style={{width:j.progress+'%'}}/></div><small>{j.progress}%</small></>:'—'}</td>
        <td>{new Date(d.created_at).toLocaleString()}</td>
        <td style={{display:'flex',gap:8,justifyContent:'flex-end'}}>{awaiting&&<button className='btn' onClick={()=>setPasswordJob(d.id)}>Enter password</button>}{(d.status==='failed'||j?.status==='failed')&&<button className='btn' disabled={busy} onClick={()=>j&&retryJob(j.id)}>Retry</button>}<button className='btn' disabled={busy} onClick={()=>deleteDocument(d.id)}>Delete</button></td>
      </tr>})}
    </tbody></table>:<p className='muted'>No statements yet. Upload your first one.</p>}
    {passwordJob&&<div className='modal-backdrop'><div className='card modal'><h3>Statement password</h3><p className='muted'>This PDF is encrypted. The password is sent only to the processing service for this attempt and is not stored.</p><input aria-label='PDF password' autoFocus type='password' value={password} onChange={e=>setPassword(e.target.value)} placeholder='PDF password' onKeyDown={e=>{if(e.key==='Enter')submitPassword()}}/><div className='modal-actions'><button className='btn' onClick={()=>setPasswordJob(null)}>Cancel</button><button className='btn primary' disabled={busy||!password} onClick={submitPassword}>{busy?'Processing…':'Unlock & process'}</button></div></div></div>}
  </section>;
}
