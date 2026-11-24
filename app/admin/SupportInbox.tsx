'use client';
import {useState} from 'react';
import {supportDeadlines} from '@/lib/support-deadlines';
import {formatDateTime} from '@/lib/display-date';
type Request={id:string;kind:string;message:string;status:string;response:string|null;created_at:string};
type Reply={id:string;author_role:'admin'|'customer';body:string;created_at:string};
export default function SupportInbox({items,loadError=false}:{items:Request[];loadError?:boolean}){
 const [tickets,setTickets]=useState(items),[open,setOpen]=useState(''),[threads,setThreads]=useState<Record<string,Reply[]>>({});
 const [filter,setFilter]=useState<'all'|'active'|'resolved'|'closed'>('all');
 const [reference,setReference]=useState('');
 const visible=tickets.filter(t=>(filter==='all'||(filter==='active'?t.status==='open'||t.status==='in_progress':t.status===filter))&&[t.id,t.kind].some(value=>value.toLowerCase().includes(reference.trim().toLowerCase())));
 const [loadingThread,setLoadingThread]=useState('');
 const [draft,setDraft]=useState<Record<string,string>>({}),[busy,setBusy]=useState(''),[feedback,setFeedback]=useState('');
 async function refresh(id:string){
  const r=await fetch('/api/support/messages?ticketId='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(30000)});
  const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Could not read ticket conversation');
  setThreads(p=>({...p,[id]:v.messages||[]}));
  return v.status as string;
 }
 async function select(id:string){if(open===id){setOpen('');return}setOpen(id);setLoadingThread(id);setFeedback('');try{await refresh(id)}catch(e){setFeedback(e instanceof Error?e.message:'Could not load conversation')}finally{setLoadingThread(current=>current===id?'':current)}}
 async function send(id:string){
  const message=draft[id]?.trim()||'';if(message.length<2||busy)return;
  setBusy(id);setFeedback('');
  try{const r=await fetch('/api/support/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticketId:id,message}),signal:AbortSignal.timeout(30000)});
   const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Reply failed');
   const status=await refresh(id);setDraft(p=>({...p,[id]:''}));setTickets(p=>p.map(t=>t.id===id?{...t,status}:t));
   setFeedback('Reply recorded. The requester can read it in Help and send a follow-up or close the ticket.');
  }catch(e){setFeedback(e instanceof Error?e.message:'Could not send reply')}finally{setBusy('')}
 }
 async function changeStatus(id:string,status:string){
  if(busy)return;setBusy(id);setFeedback('');
  try{const r=await fetch('/api/support/messages',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticketId:id,status}),signal:AbortSignal.timeout(30000)});
   const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Status change failed');
   setTickets(p=>p.map(t=>t.id===id?{...t,status}:t));setFeedback('Ticket marked '+status.replaceAll('_',' ')+'.');
  }catch(e){setFeedback(e instanceof Error?e.message:'Status change failed')}finally{setBusy('')}
 }
 const active=tickets.filter(t=>t.status==='open'||t.status==='in_progress').length;
 return <section className="card support-inbox" style={{marginTop:20}}>
  <div className="section-head"><div><h2>Support inbox</h2><p className="muted">{loadError?'Request counts unavailable.':`${active} active · ${tickets.length} in the latest loaded requests (up to 100).`} Admin replies are visible under Help for the submitting user.</p></div></div>
  {feedback&&<p role="status" className="status">{feedback}</p>}
  {loadError&&<p role="alert" className="status warn">Support requests could not load. Refresh this page to try again.</p>}
  {!loadError&&tickets.length>0&&<div className="rule-library-filters"><label>Find a request<input type="search" value={reference} onChange={event=>setReference(event.target.value)} placeholder="Reference or request type"/></label><div className="record-filterbar"><div className="record-filters" role="group" aria-label="Support inbox status">{(['all','active','resolved','closed'] as const).map(value=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value==='all'?'All':value==='active'?'Active':value==='resolved'?'Resolved':'Closed'}</button>)}</div><span role="status">{visible.length} of {tickets.length} shown</span></div></div>}
  {!tickets.length?<p className="muted">{loadError?'Requests are unavailable.':'No support or privacy requests yet.'}</p>:visible.length===0?<div className="empty-state"><h3>No matching requests</h3><button type="button" className="btn small" onClick={()=>{setFilter('all');setReference('')}}>Clear filters</button></div>:visible.map(t=><article key={t.id} className="record-row">
   <button type="button" className="btn" aria-expanded={open===t.id} aria-controls={open===t.id?`support-thread-${t.id}`:undefined} onClick={()=>void select(t.id)}>{t.kind} · {t.status.replaceAll('_',' ')} · {t.id.slice(0,8)}</button>
   <p className="request-deadline">Received {formatDateTime(t.created_at)} · acknowledge by {formatDateTime(supportDeadlines(t.created_at).acknowledgementBy)} · resolution target {formatDateTime(supportDeadlines(t.created_at).resolutionBy)}</p>
   {open===t.id&&<div className="support-thread" id={`support-thread-${t.id}`} aria-busy={loadingThread===t.id}>
    {loadingThread===t.id&&<p role="status" className="muted">Loading conversation…</p>}
    <div className="support-thread-history"><p className="request-message"><strong>Customer · Original request</strong></p><p className="request-message">{t.message}</p>
     {t.response&&<p className="request-message"><strong>Previous admin reply</strong> {t.response}</p>}
     {(threads[t.id]||[]).map(m=><div key={m.id} className="support-thread-message"><strong>{m.author_role==='admin'?'Bankverto support':'Customer'} · {formatDateTime(m.created_at)}</strong><p className="request-message">{m.body}</p></div>)}
    </div>
    <label>Reply to requester<textarea rows={4} maxLength={4000} value={draft[t.id]||''} onChange={e=>setDraft(p=>({...p,[t.id]:e.target.value}))} placeholder="Your response will appear in their Help ticket."/></label>
    <div className="row-actions">
     <button type="button" className="btn primary" disabled={busy===t.id||(draft[t.id]||'').trim().length<2} onClick={()=>void send(t.id)}>{busy===t.id?'Updating…':'Send reply'}</button>
     {(['open','in_progress','resolved','closed'] as const).filter(v=>v!==t.status).map(v=><button key={v} type="button" className="btn small" disabled={busy===t.id} onClick={()=>void changeStatus(t.id,v)}>{v==='resolved'?'Mark resolved':v==='closed'?'Close':v==='in_progress'?'In progress':'Reopen'}</button>)}
    </div>
   </div>}
  </article>)}
 </section>;
}
