'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/browser';
import ProcessingStatus from '../components/ProcessingStatus';

type Doc={id:string;original_filename:string;status:string;created_at:string};
type Job={id:string;document_id:string;status:string;progress:number;stage:string|null;error_code:string|null;error_message:string|null};
const friendlyError=(j:Job)=>j.error_message||({password_required:'This statement needs its PDF password.',invalid_password:'The password was not accepted. Try again.',file_too_large:'The file is too large.',quota_exceeded:'Your plan quota has been reached.'}[j.error_code||'']||'Processing could not be completed.');

export default function DashboardLive({initialDocs,initialJobs,workspaceId}:{initialDocs:Doc[];initialJobs:Job[];workspaceId:string}){
  const [docs,setDocs]=useState(initialDocs);
  const [jobs,setJobs]=useState<Record<string,Job>>(()=>Object.fromEntries(initialJobs.map(job=>[job.document_id,job])));
  const [passwordJob,setPasswordJob]=useState<string|null>(null);
  const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [actionError,setActionError]=useState('');
  const supabase=useMemo(()=>createClient(),[]);

  const refresh=useCallback(async()=>{
    if(!workspaceId)return;
    const {data}=await supabase.from('documents').select('id,original_filename,status,created_at').eq('workspace_id',workspaceId).order('created_at',{ascending:false}).limit(10);
    if(data)setDocs(data as Doc[]);
    const ids=(data||[]).map(d=>d.id);
    if(!ids.length)return;
    const {data:jobRows}=await supabase.from('processing_jobs').select('id,document_id,status,progress,stage,error_code,error_message').in('document_id',ids);
    if(jobRows)setJobs(Object.fromEntries((jobRows as Job[]).map((j:Job)=>[j.document_id,j])));
  },[supabase,workspaceId]);

  const hasActiveJob=docs.some(doc=>!['completed','failed','awaiting_input'].includes(doc.status));
  useEffect(()=>{
    if(!hasActiveJob)return;
    let cancelled=false;
    const timer=window.setTimeout(async()=>{
      if(document.visibilityState==='visible'&&!cancelled)await refresh();
    },1800);
    return()=>{cancelled=true;window.clearTimeout(timer)};
  },[hasActiveJob,jobs,refresh]);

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

  return <section className='card statements-card' style={{marginTop:18}}>
    <div className='section-head'><div><h2>Recent statements</h2><p className='muted'>Processing status updates automatically.</p></div><button className='btn' onClick={refresh}>Refresh</button></div>
    {actionError&&<div className='status warn' style={{marginBottom:12}}>{actionError}</div>}
    {docs.length?<div className='table-wrap'><table className='table statement-table'><thead><tr><th>File</th><th>Processing</th><th>Created</th><th><span className='sr-only'>Actions</span></th></tr></thead><tbody>
      {docs.map(d=>{const j=jobs[d.id];const awaiting=d.status==='awaiting_input'||j?.status==='awaiting_input';return <tr key={d.id}>
        <td><Link href={'/statements/'+d.id}>{d.original_filename}</Link>{d.status==='completed'&&<div className='muted' style={{fontSize:12,marginTop:4}}>Ready to review & export</div>}</td>
        <td>{j?<ProcessingStatus compact stage={j.stage} status={j.status} progress={j.progress}/>:<span className={'status '+(d.status==='completed'?'ok':awaiting?'warn':'')}>{d.status.replaceAll('_',' ')}</span>}{(d.status==='failed'||j?.status==='failed')&&<div className='error' style={{fontSize:12,marginTop:7}}>{j?friendlyError(j):'Processing failed.'}</div>}</td>
        <td>{new Date(d.created_at).toLocaleString()}</td>
        <td><div className='row-actions'>{awaiting&&<button className='btn small' onClick={()=>setPasswordJob(d.id)}>Enter password</button>}{(d.status==='failed'||j?.status==='failed')&&<button className='btn small' disabled={busy} onClick={()=>j&&retryJob(j.id)}>Retry</button>}<button className='btn small' disabled={busy} onClick={()=>deleteDocument(d.id)}>Delete</button></div></td>
      </tr>})}
    </tbody></table></div>:<p className='muted'>No statements yet. Upload your first one.</p>}
    {passwordJob&&<div className='modal-backdrop'><div className='card modal'><h3>Statement password</h3><p className='muted'>This PDF is encrypted. The password is sent only to the processing service for this attempt and is not stored.</p><input aria-label='PDF password' autoFocus type='password' value={password} onChange={e=>setPassword(e.target.value)} placeholder='PDF password' onKeyDown={e=>{if(e.key==='Enter')submitPassword()}}/><div className='modal-actions'><button className='btn' onClick={()=>setPasswordJob(null)}>Cancel</button><button className='btn primary' disabled={busy||!password} onClick={submitPassword}>{busy?'Processing…':'Unlock & process'}</button></div></div></div>}
  </section>;
}
