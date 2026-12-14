'use client';
import {useEffect,useRef,useState} from 'react';
import AccountingExport from './AccountingExport';
import ScheduledExportControls from './ScheduledExportControls';
import ExportDialog from './ExportDialog';
import {waitForExportPoll} from '@/lib/exports/polling';
import {createTimeoutSignal} from '@/lib/abort-signal';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function ExportControls({workspaceId,clientId,documentId,managerTools=true,hasDistinctValueDates=true}:{workspaceId?:string;clientId?:string;documentId?:string;managerTools?:boolean;hasDistinctValueDates?:boolean}){
 return <ScopedExportControls key={`${workspaceId||'personal'}:${clientId||'all'}:${documentId||'all'}`} workspaceId={workspaceId} clientId={clientId} documentId={documentId} managerTools={managerTools} hasDistinctValueDates={hasDistinctValueDates}/>;
}

function ScopedExportControls({workspaceId,clientId,documentId,managerTools,hasDistinctValueDates}:{workspaceId?:string;clientId?:string;documentId?:string;managerTools:boolean;hasDistinctValueDates:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[pendingId,setPendingId]=useState('');
 const [dateBasis,setDateBasis]=useState<'posting'|'value'>('posting');
 const storageKey=`bankverto:export:${workspaceId||'personal'}:${clientId||'all'}${documentId?':'+documentId:''}`;
 const polling=useRef<AbortController|null>(null);
 const [readyFile,setReadyFile]=useState<{path:string;name:string}|null>(null);
 const readyUrl=useRef('');
 useEffect(()=>()=>{if(readyUrl.current)URL.revokeObjectURL(readyUrl.current)},[]);
 useEffect(()=>()=>{polling.current?.abort()},[storageKey]);
 function rememberJob(id:string){setPendingId(id);try{if(id)localStorage.setItem(storageKey,JSON.stringify({id,expiresAt:Date.now()+7*24*60*60*1000}));else localStorage.removeItem(storageKey)}catch{}}
 function restoreJob(){try{const raw=localStorage.getItem(storageKey)||'';if(!raw)return;const saved=UUID.test(raw)?{id:raw,expiresAt:Date.now()+7*24*60*60*1000}:JSON.parse(raw);if(UUID.test(saved?.id)&&Number.isFinite(saved.expiresAt)&&saved.expiresAt>Date.now()){setPendingId(saved.id);setMessage('A background export was started here. Check its current status below.')}else localStorage.removeItem(storageKey)}catch{try{localStorage.removeItem(storageKey)}catch{}}}

 function downloadBlob(blob:Blob,format:string,path:string){
  if(readyUrl.current)URL.revokeObjectURL(readyUrl.current);
  const url=URL.createObjectURL(blob),name=(documentId?'bankverto-statement-transactions.':'bankverto-transactions.')+format;
  readyUrl.current=url;setReadyFile({path,name});
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 }

 async function checkJob(id:string,download=true,signal?:AbortSignal){
  signal?.throwIfAborted();
  const timeout=createTimeoutSignal(15000,signal);
  try{
   const response=await fetch('/api/export/jobs?id='+encodeURIComponent(id),{cache:'no-store',signal:timeout.signal});
   const body=await response.json().catch(()=>({}));
   signal?.throwIfAborted();
   if(!response.ok){if(response.status===404||response.status===410)rememberJob('');throw Error(body.error||'Export status could not be checked.')}
   const job=body.export;
   if(job.status==='completed'&&job.downloadUrl){
    rememberJob('');setMessage('Background export ready · '+Number(job.row_count||0).toLocaleString()+' rows.');
    if(download)window.location.assign(job.downloadUrl);
    return true;
   }
   if(job.status==='failed'){rememberJob('');throw Error(job.error_code==='export_retry_limit'?'Background export could not be generated after several attempts. Narrow the date range and retry.':'Background export failed. Please try again.')}
   setMessage('Background export is '+job.status+'. You can leave it running and check again.');
   return false;
  }finally{timeout.cleanup();}
 }

 async function queueLarge(format:string,from:string,to:string,signal:AbortSignal){
  signal.throwIfAborted();
  if(documentId)throw Error('This statement exceeds the 25,000-transaction export limit.');
  const timeout=createTimeoutSignal(30000,signal);
  let response:Response;
  try{
   response=await fetch('/api/export/jobs',{method:'POST',headers:{'Content-Type':'application/json'},signal:timeout.signal,body:JSON.stringify({format,from:from||null,to:to||null,workspaceId:workspaceId||null,clientId:clientId||null})});
  }finally{timeout.cleanup();}
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(body.error||'Large export could not be queued.');
  const id=String(body.exportId||'');if(!UUID.test(id))throw Error('Background export did not return a valid job reference.');
  rememberJob(id);setMessage('Your export is running in the background. Return here in the same browser to check its progress.');
  for(let i=0;i<40;i++){await waitForExportPoll(signal);if(await checkJob(id,true,signal))return}
  setMessage('Your export is still running. You can close this page and use Check export when you return.');
 }

 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('');setReadyFile(null);if(readyUrl.current){URL.revokeObjectURL(readyUrl.current);readyUrl.current=''}
  polling.current?.abort();
  const controller=new AbortController();polling.current=controller;
  const data=new FormData(e.currentTarget);const format=String(data.get('format'));const from=String(data.get('from')||''),to=String(data.get('to')||'');
  const params=new URLSearchParams();if(documentId)params.set('documentId',documentId);if(from)params.set('from',from);if(to)params.set('to',to);if(dateBasis==='value')params.set('dateBasis','value');if(workspaceId){params.set('workspaceId',workspaceId);params.set('workspace','ca');if(clientId)params.set('clientId',clientId)}
  const timeout=createTimeoutSignal(60000,controller.signal);
  try{
   if(data.get('background')==='on'){await queueLarge(format,from,to,controller.signal);return}
   const path=workspaceId&&format==='csv'?'/api/export/ca?format='+encodeURIComponent(format)+'&'+params.toString():'/api/export/'+encodeURIComponent(format)+'?'+params.toString();
   const response=await fetch(path,{signal:timeout.signal});
   if(response.status===413){await queueLarge(format,from,to,controller.signal);return}
   if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.error||'Export could not complete. Please try again.')}
   const blob=await response.blob();controller.signal.throwIfAborted();downloadBlob(blob,format,path);setMessage('Export prepared.');
  }catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setError(e instanceof Error?e.message:'Export failed.')}
  finally{timeout.cleanup();setBusy(false)}
 }

 async function recheck(){if(!pendingId||busy)return;setBusy(true);setError('');polling.current?.abort();const controller=new AbortController();polling.current=controller;try{await checkJob(pendingId,true,controller.signal)}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setError(e instanceof Error?e.message:'Export status could not be checked.')}finally{setBusy(false)}}

 return <div className="export-tools-group"><ExportDialog title={documentId?"Export statement":"Export transactions"} onOpen={documentId?undefined:restoreJob}><form onSubmit={submit} aria-busy={busy}>{!documentId&&<><label>From<input type="date" name="from"/></label><label>To<input type="date" name="to"/></label></>}<label>Format<select name="format"><option value="csv">CSV</option><option value="xlsx">Excel (.xlsx)</option><option value="json">JSON</option></select></label>{hasDistinctValueDates&&<div className="export-date-basis" role="group" aria-label="Export date basis"><span className="export-date-basis-label">Date basis</span><div className="export-pill-toggle"><button type="button" className={dateBasis==='posting'?'is-active':undefined} aria-pressed={dateBasis==='posting'} disabled={busy} onClick={()=>setDateBasis('posting')}>Posting Date</button><button type="button" className={dateBasis==='value'?'is-active':undefined} aria-pressed={dateBasis==='value'} disabled={busy} onClick={()=>setDateBasis('value')}>Value Date</button></div></div>}{!documentId&&<label className="export-background"><input type="checkbox" name="background"/>Prepare in background</label>}<button className="btn primary" disabled={busy}>{busy?'Preparing export…':'Download export'}</button>{pendingId&&<button type="button" className="btn" disabled={busy} onClick={()=>void recheck()}>Check export</button>}{error&&<p role="alert" className="status warn">{error}</p>}{message&&<p role="status" className="status ok">{message}</p>}{readyFile&&<a className="btn" href={readyFile.path} download={readyFile.name}>Download file again</a>}</form></ExportDialog>{managerTools&&!documentId&&<ScheduledExportControls workspaceId={workspaceId} clientId={clientId}/>}{managerTools&&!documentId&&workspaceId&&clientId&&<AccountingExport key={workspaceId+":"+clientId} workspaceId={workspaceId} clientId={clientId}/>}</div>
}
