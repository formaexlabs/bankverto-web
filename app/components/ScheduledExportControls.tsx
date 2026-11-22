'use client';
import {useEffect,useState} from 'react';
import posthog from 'posthog-js';
import {formatDate} from '@/lib/display-date';
import ExportDialog from './ExportDialog';

type Schedule={
 frequency:'daily'|'weekly'|'monthly';format:'csv'|'xlsx'|'json';
 enabled:boolean;next_run_at:string;last_export_id:string|null;pending_export_id:string|null;
 last_error_code:string|null;client_id:string|null;
};
type Payload={schedule:Schedule|null;configured:boolean;allowed:boolean;requiredPlan:string;error?:string};

export default function ScheduledExportControls({workspaceId,clientId}:{workspaceId?:string;clientId?:string}){
 const [data,setData]=useState<Payload|null>(null);
 const [frequency,setFrequency]=useState('weekly'),[format,setFormat]=useState('csv');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [lastStatus,setLastStatus]=useState('');
 const query=workspaceId?'?workspaceId='+encodeURIComponent(workspaceId):'';
 async function load(){
  const response=await fetch('/api/export/schedules'+query,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  const value=await response.json().catch(()=>({})) as Payload;
  if(!response.ok)throw Error(value.error||'Scheduling preferences are unavailable.');
  setData(value);
  if(value.schedule){setFrequency(value.schedule.frequency);setFormat(value.schedule.format)}
 }
 useEffect(()=>{
  let active=true;
  fetch('/api/export/schedules'+query,{cache:'no-store',signal:AbortSignal.timeout(15000)}).then(async r=>{
   const value=await r.json().catch(()=>({})) as Payload;
   if(!r.ok)throw Error(value.error||'Could not load schedule');
   if(active){setData(value);if(value.schedule){setFrequency(value.schedule.frequency);setFormat(value.schedule.format)}}
  }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Could not load schedule')});
  return ()=>{active=false};
 },[query]);
 async function save(event:React.FormEvent){
  event.preventDefault();if(busy)return;setBusy(true);setError('');setMessage('');
  try{
   const res=await fetch('/api/export/schedules'+query,{
    method:'POST',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json'},
    body:JSON.stringify({frequency,format,clientId:clientId||null}),
   });
   const value=await res.json().catch(()=>({})) as {error?:string};
   if(!res.ok)throw Error(value.error||'Could not save schedule.');
   posthog.capture('scheduled_export_enabled',{frequency,format,export_scope:clientId?'ca_client':workspaceId?'ca_workspace':'personal'});
   await load();setMessage('Schedule saved. See the next run date below.');
  }catch(e){setError(e instanceof Error?e.message:'Could not save schedule.')}
  finally{setBusy(false)}
 }
 async function disable(){
  if(busy)return;setBusy(true);setError('');setMessage('');
  try{
   const res=await fetch('/api/export/schedules'+query,{method:'DELETE',signal:AbortSignal.timeout(15000)});
   const value=await res.json().catch(()=>({})) as {error?:string};
   if(!res.ok)throw Error(value.error||'Could not stop schedule.');
   posthog.capture('scheduled_export_disabled',{export_scope:clientId?'ca_client':workspaceId?'ca_workspace':'personal'});
   await load();setMessage('Automatic exports disabled.');
  }catch(e){setError(e instanceof Error?e.message:'Could not disable schedule.')}
  finally{setBusy(false)}
 }
 async function checkLast(){
  const id=data?.schedule?.last_export_id;if(!id)return;
  setLastStatus('Checking…');
  try{
   const res=await fetch('/api/export/jobs?id='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(15000)});
   const value=await res.json().catch(()=>({})) as {export?:{status:string;downloadUrl:string|null};error?:string};
   if(!res.ok)throw Error(value.error||'This export is no longer available.');
   setLastStatus(value.export?.status||'Unknown status');
   if(value.export?.status==='completed'&&value.export.downloadUrl)window.location.assign(value.export.downloadUrl);
  }catch(e){setLastStatus(e instanceof Error?e.message:'Export unavailable')}
 }
 const active=data?.schedule?.enabled;
 return <ExportDialog title="Scheduled exports" triggerLabel={'Scheduled exports'+(active?' · Active':'')}>
  <div className="export-schedule-panel">
   <p className="muted">Prepare a CSV, Excel or JSON file on your chosen schedule. The date ranges use UTC. Files are available in Bankverto for seven days; no email attachment is sent.</p>
   {data?.allowed===false&&<p className="status" role="status">Scheduled exports are included in {data.requiredPlan}. Manual exports remain available.</p>}
   {data?.configured===false&&<p className="status warn" role="status">Scheduled exports are temporarily unavailable. Manual exports still work.</p>}
   {active&&data?.schedule&&<div className="status ok" role="status"><strong>Next run:</strong> {formatDate(data.schedule.next_run_at)}
    {data.schedule.pending_export_id?' · Preparing export':''}
    {data.schedule.last_error_code?' · Previous run needs attention':''}</div>}
   <form onSubmit={save} aria-busy={busy}>
    <label>Frequency<select value={frequency} onChange={e=>setFrequency(e.target.value)}><option value="daily">Daily · Previous UTC day</option><option value="weekly">Weekly · Previous Monday–Sunday</option><option value="monthly">Monthly · Previous calendar month</option></select></label>
    <label>Format<select value={format} onChange={e=>setFormat(e.target.value)}><option value="csv">CSV</option><option value="xlsx">Excel (.xlsx)</option><option value="json">JSON</option></select></label>
    {clientId&&<p className="muted">Scope: this selected CA client. Only one active schedule is permitted per practice workspace.</p>}
    <button type="submit" className="btn primary" disabled={busy||data?.configured!==true||data?.allowed!==true}>{busy?'Saving…':active?'Update schedule':'Enable schedule'}</button>
    {active&&<button type="button" className="btn" disabled={busy} onClick={()=>void disable()}>Disable</button>}
    {data?.schedule?.last_export_id&&<button type="button" className="btn" onClick={()=>void checkLast()}>Check latest scheduled export</button>}
   </form>
   {lastStatus&&<p role="status" className="muted">Export status: {lastStatus}</p>}
   {error&&<p role="alert" className="status warn">{error}</p>}
   {message&&<p role="status" className="status ok">{message}</p>}
  </div>
 </ExportDialog>;
}
