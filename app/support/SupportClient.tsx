'use client';
import {supportDeadlines} from '@/lib/support-deadlines';
import PageHeader from '@/app/components/PageHeader';
import {formatDateTime} from "@/lib/display-date";
import {useCallback,useEffect,useRef,useState} from 'react';
import AppNav from '../components/AppNav';
import Brand from '../components/Brand';
import Link from 'next/link';
import SupportContact from '../components/SupportContact';
type Item={id:string;kind:string;message:string;status:string;response:string|null;created_at:string};
type Reply={id:string;author_role:'admin'|'customer';body:string;created_at:string};
function supportError(error:unknown,fallback:string){
 if(error instanceof Error&&['TimeoutError','AbortError'].includes(error.name))return 'The service took too long. Check your requests or conversation before retrying.';
 return error instanceof Error&&!(error instanceof TypeError)?error.message:fallback;
}
export default function Support({standalone=false}:{standalone?:boolean}){
 const [items,setItems]=useState<Item[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[success,setSuccess]=useState(''),[loading,setLoading]=useState(true);
 const [expanded,setExpanded]=useState(''),[threads,setThreads]=useState<Record<string,Reply[]>>({});
 const submissionId=useRef<string|null>(null);
 const [drafts,setDrafts]=useState<Record<string,string>>({}),[ticketBusy,setTicketBusy]=useState('');
 function downloadReceipt(item:Item){const blob=new Blob([JSON.stringify({service:'Bankverto',reference:item.id,type:item.kind,message:item.message,status:item.status,response:item.response,receivedAt:item.created_at,...supportDeadlines(item.created_at)},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='bankverto-request-'+item.id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const load=useCallback(()=>fetch('/api/support',{cache:'no-store',signal:AbortSignal.timeout(15000)})
  .then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Requests could not load.');setItems(d.requests||[]);setError('')})
  .catch(e=>setError(supportError(e,'Requests could not load.')))
  .finally(()=>setLoading(false)),[]);
 useEffect(()=>{void load()},[load]);
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;const form=e.currentTarget,data=new FormData(form);setBusy(true);setError('');setSuccess('');try{const r=await fetch('/api/support',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({kind:data.get('kind'),message:data.get('message'),requestId:submissionId.current??(submissionId.current=crypto.randomUUID())})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Request could not save.');setSuccess(`Request received and recorded. Reference: ${d.id}`);submissionId.current=null;form.reset();await load()}catch(e){setError(supportError(e,'Request could not save.'))}finally{setBusy(false)}}
 async function openTicket(id:string){setExpanded(current=>current===id?'':id);setError('');try{const r=await fetch('/api/support/messages?ticketId='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(15000)});const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Conversation unavailable');setThreads(prev=>({...prev,[id]:v.messages||[]}))}catch(e){setError(supportError(e,'Could not load replies'))}}
 async function updateTicket(id:string,action:'reply'|'closed'|'open'){
  const message=drafts[id]?.trim()||'';if(action==='reply'&&message.length<2)return;
  setTicketBusy(id);setError('');setSuccess('');
  try{
   const r=await fetch('/api/support/messages',{method:action==='reply'?'POST':'PATCH',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify(action==='reply'?{ticketId:id,message}:{ticketId:id,status:action})});
   const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Ticket update failed');
   setDrafts(p=>({...p,[id]:''}));await Promise.all([openMessages(id),load()]);
   setSuccess(action==='reply'?'Follow-up sent.':'Ticket '+(action==='closed'?'closed.':'reopened.'));
  }catch(e){setError(supportError(e,'Ticket could not be updated'))}finally{setTicketBusy('')}
 }
 async function openMessages(id:string){const r=await fetch('/api/support/messages?ticketId='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(15000)});const v=await r.json().catch(()=>({}));if(r.ok)setThreads(prev=>({...prev,[id]:v.messages||[]}))}
 return <main className={`shell dashboard ${standalone?'support-page':''}`}>{standalone?<nav className="nav"><Brand href="/dashboard"/><Link href="/workspaces">All workspaces</Link></nav>:<AppNav/>}<PageHeader><div><h1>Help & privacy requests</h1><p className="muted">Send a request and track the response here. Include relevant document IDs, never passwords or full account numbers.</p><SupportContact/><p className="muted">Indian consumer complaints: acknowledgement within 48 hours; resolution within one month. In-app submissions receive a reference immediately. You can download your recorded request below.</p><Link href="/refunds">Refunds & cancellation</Link></div></PageHeader>
 {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>{setLoading(true);setError('');void load()}}>Retry</button></div>}{success&&<div role="status" className="status ok">{success}</div>}
 <div className="support-layout"><form className="card auth-fields" onSubmit={submit} aria-busy={busy}><div className="form-intro"><span className="form-kicker">Support</span><h2>How can we help?</h2></div><label>Request type<select name="kind"><option value="support">Product support</option><option value="access">Access or portability</option><option value="correction">Correct personal information</option><option value="deletion">Delete account or data</option><option value="objection">Object, restrict or withdraw consent</option><option value="billing">Billing or refund</option></select></label><label>Details<textarea name="message" required minLength={10} maxLength={4000} rows={5}/></label><p className="muted">A deletion request is reviewed before any data is removed. Read the <Link href="/privacy">Privacy Policy</Link> for retention and rights information.</p><button className="btn primary" disabled={busy}>{busy?'Saving request…':'Send request'}</button></form>
 <section className="card support-history" aria-busy={loading}><h2>Your requests</h2>{loading?<p role="status" className="muted">Loading requests…</p>:!items.length?<div className="empty-state"><h3>No requests</h3><p className="muted">Support and privacy requests you submit will appear here with their current status.</p></div>:items.map(x=><article key={x.id} className="record-row"><strong>{x.kind} · {x.status.replaceAll('_',' ')}</strong><p className="request-message">{x.message}</p>{x.response&&<p className="request-message"><strong>Response: </strong>{x.response}</p>}<small className="muted">{formatDateTime(x.created_at)} · {x.id}</small><p className='request-deadline'>Resolution due: {formatDateTime(supportDeadlines(x.created_at).resolutionBy)}</p><div className="row-actions"><button type="button" className="btn small" aria-expanded={expanded===x.id} onClick={()=>void openTicket(x.id)}>{expanded===x.id?'Hide conversation':'View conversation & reply'}</button><button type="button" className="btn small" onClick={()=>downloadReceipt(x)}>Download receipt</button></div>
 {expanded===x.id&&<section className="support-thread" aria-label={'Conversation for '+x.id}><div className="support-thread-history"><p><strong>You · Original request</strong></p><p className="request-message">{x.message}</p>{x.response&&<div className="support-thread-message"><strong>Bankverto · Previous reply</strong><p>{x.response}</p></div>}{(threads[x.id]||[]).map(m=><div key={m.id} className="support-thread-message"><strong>{m.author_role==='admin'?'Bankverto support':'You'} · {formatDateTime(m.created_at)}</strong><p className="request-message">{m.body}</p></div>)}</div>
 <label>Ask a follow-up<textarea rows={3} minLength={2} maxLength={4000} value={drafts[x.id]||''} onChange={e=>setDrafts(p=>({...p,[x.id]:e.target.value}))} placeholder="Explain what you still need help with"/></label>
 <div className="row-actions"><button className="btn primary small" type="button" disabled={ticketBusy===x.id||(drafts[x.id]||'').trim().length<2} onClick={()=>void updateTicket(x.id,'reply')}>{ticketBusy===x.id?'Updating…':'Send follow-up'}</button><button type="button" className="btn small" disabled={ticketBusy===x.id} onClick={()=>void updateTicket(x.id,x.status==='closed'?'open':'closed')}>{x.status==='closed'?'Reopen ticket':'Close ticket'}</button></div></section>}
 </article>)}</section></div></main>
}
