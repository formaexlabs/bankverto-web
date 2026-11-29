"use client";
import RowActions from '@/app/components/RowActions';
import {validClientDirectory} from '@/lib/workspace-directory-contract';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import styles from './CAClients.module.css';
import {workspaceCookieValue} from "@/lib/ca-workspace-request";
import {formatDate} from "@/lib/display-date";
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import {Trash2} from "lucide-react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Client={id:string;name:string;email:string|null;status:string;created_at:string;deletion_started_at?:string|null};
type Payload={clients?:Client[];workspaceId?:string;canManageClients?:boolean;error?:string};

export default function CAClientsPage(){
 const [clients,setClients]=useState<Client[]>([]);
 const [search,setSearch]=useState('');
 const visible=clients.filter(client=>[client.name,client.email].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())));
 const [name,setName]=useState(""),[email,setEmail]=useState("");
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [directoryReady,setDirectoryReady]=useState(false);
 const [workspaceId,setWorkspaceId]=useState("");
 const [canManageClients,setCanManageClients]=useState(false);
 const [deleteTarget,setDeleteTarget]=useState<Client|null>(null),[deleting,setDeleting]=useState(false),[deleteError,setDeleteError]=useState("");
 const [deleteProgress,setDeleteProgress]=useState("");
 const cancelDeleteRef=useRef<HTMLButtonElement>(null),directoryRef=useRef<HTMLHeadingElement>(null);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{if(deleteTarget)cancelDeleteRef.current?.focus()},[deleteTarget]);

 const loadData=useCallback(()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setDirectoryReady(false);
  const params=new URLSearchParams(window.location.search);
  const selected=params.get("workspaceId")||workspaceCookieValue(document.cookie);
  return fetch("/api/ca/clients"+window.location.search,{cache:"no-store",signal:controller.signal}).then(async (response)=>{
   const data=await response.json().catch(()=>({})) as Payload;
   if(controller.signal.aborted)return;
   if(!response.ok)throw Error(data?.error||"Could not load clients.");
   if(!validClientDirectory(data,selected))throw Error("The selected practice’s client directory could not be verified. Please retry.");
   setWorkspaceId(data.workspaceId!);
   setCanManageClients(data.canManageClients===true);
   setClients(data.clients!);
   setDirectoryReady(true);
  }).catch(e=>{
   if(controller.signal.aborted)return;
   setClients([]);setCanManageClients(false);setWorkspaceId("");setDirectoryReady(false);
   setError(e instanceof Error?e.message:"Could not connect. Please retry.");
  }).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
 },[]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");return loadData(...args)};
 useEffect(()=>{void loadData();return()=>request.current?.abort()},[loadData]);

 async function create(e:FormEvent){
  e.preventDefault();if(saving||loading||!directoryReady||!canManageClients||!workspaceId)return;setSaving(true);setError("");setMessage("");
  try{
   const response=await fetch("/api/ca/clients?workspaceId="+encodeURIComponent(workspaceId),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,email:email.trim()||null})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||"Could not create client.");
   setName("");setEmail("");setMessage("Client created.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not create client.")}
  finally{setSaving(false)}
 }

 function cancelDelete(){
  const id=deleteTarget?.id;setDeleteTarget(null);setDeleteError("");
  if(id)document.getElementById("delete-client-"+id)?.focus();
 }

 async function removeClient(){
  if(!deleteTarget||deleting||saving||loading||!directoryReady||!workspaceId||!canManageClients)return;
  const client=deleteTarget;setDeleting(true);setDeleteError("");setMessage("");setDeleteProgress("Removing statements and client records…");
  try{
   let finished=false;let stalled=0;let previousRemaining:number|null=null;
   while(!finished){
    const response=await fetch("/api/ca/clients?workspaceId="+encodeURIComponent(workspaceId),{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({clientId:client.id}),signal:AbortSignal.timeout(45000)});
    const data=await response.json().catch(()=>({}));
    if(data.pending)setClients(items=>items.map(item=>item.id===client.id?{...item,deletion_started_at:item.deletion_started_at||new Date().toISOString()}:item));
    if(!response.ok)throw Error(data.error||"Could not delete the client. Please retry.");
    if(data.pending){
     const remaining=Number(data.remaining);
     if(!Number.isSafeInteger(remaining)||remaining<1)throw Error("Could not confirm deletion progress. Retry to continue.");
     stalled=previousRemaining===remaining?stalled+1:0;previousRemaining=remaining;
     if(stalled>1)throw Error("Deletion paused. Retry to continue from the remaining records.");
     setDeleteProgress("Deleting client records… "+remaining.toLocaleString("en-IN")+" items remaining.");
    }else if(data.deleted)finished=true;
    else throw Error("Could not confirm deletion. Please retry.");
   }
   setClients(items=>items.filter(item=>item.id!==client.id));setDeleteTarget(null);setMessage(client.name+" deleted.");directoryRef.current?.focus();
  }catch(e){setDeleteError(e instanceof Error?e.message:"Could not delete the client. Please retry.")}
  finally{setDeleting(false)}
 }

 return <main className={"page ca-page "+styles.desk}>
  <PageHeader iconKey="clients" className={styles.header}><div><h1>Clients</h1><p className="muted">{canManageClients?"Add clients and open their statements.":"Client records in this practice."}</p></div><div className="section-actions"><CAWorkspaceSwitcher/></div></PageHeader>
  {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>void load()}>Retry</button></div>}
  {message&&<div role="status" className="status ok">{message}</div>}
  {directoryReady&&!loading&&<dl className={styles.directorySummary} aria-label="Client directory summary"><div><dt>Clients in practice</dt><dd>{clients.length}</dd></div><div><dt>Active clients</dt><dd>{clients.filter(c=>c.status==="active"&&!c.deletion_started_at).length}</dd></div><div><dt>Directory access</dt><dd>{canManageClients?"Manage":"Read only"}</dd></div></dl>}
  <div className={styles.clientDesk} data-manage={canManageClients}>
   <section className={"card "+styles.clientRecords} aria-busy={loading}>
    <div className="section-head"><div><h2 ref={directoryRef} tabIndex={-1}>Your clients</h2><p className="muted">Open a client to view their statements.</p></div><label className={styles.searchField}>Find a client<input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Name or email"/></label></div>
    {deleteTarget&&<section className="client-delete-confirm" aria-labelledby="delete-client-heading" aria-busy={deleting}><div><h3 id="delete-client-heading">Delete {deleteTarget.name}?</h3><p>This permanently deletes the client, their statements and transactions, client exports and portal access. Statements shared with other clients stay in the practice. Used quota is not restored.</p>{deleting&&<p role="status" className="client-delete-progress">{deleteProgress}</p>}{deleteError&&<p className="client-delete-error" role="alert">{deleteError}</p>}</div><div className="client-delete-confirm-actions"><button ref={cancelDeleteRef} type="button" className="btn" disabled={deleting} onClick={cancelDelete}>Cancel</button><button type="button" className="btn client-delete-button" disabled={deleting||saving||loading||!directoryReady} onClick={()=>void removeClient()}>{deleting?"Deleting…":"Delete client"}</button></div></section>}
    {loading?<p role="status" className="muted">Loading clients…</p>:!directoryReady?<div className="empty-state" role="status"><h3>Client directory unavailable</h3><p className="muted">The selected practice’s client list could not be verified. Retry loading before making changes.</p></div>:clients.length===0?<div className="empty-state"><h3>No clients yet</h3><p className="muted">{canManageClients?"Add a client to begin uploading client statements.":"No client records are available."}</p></div>:!visible.length?<div className="empty-state"><h3>No clients match “{search}”</h3><button type="button" className="btn" onClick={()=>setSearch('')}>Clear search</button></div>:<TableFrame label="Clients" className="table-wrap"><table className="mobile-card-table ca-clients-table"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Status</th><th scope="col">Added</th><th scope="col">Actions</th></tr></thead><tbody>{visible.map(client=><tr key={client.id}><td data-label="Name"><Link className="ca-client-name" href={`/ca/documents?clientId=${encodeURIComponent(client.id)}&workspaceId=${encodeURIComponent(workspaceId)}`}>{client.name}</Link></td><td data-label="Email">{client.email||"—"}</td><td data-label="Status">{client.deletion_started_at?"Deletion pending":client.status.replaceAll("_"," ")}</td><td data-label="Added">{formatDate(client.created_at)}</td><td data-label="Actions"><div className="ca-client-actions">{client.status==="active"&&!client.deletion_started_at?<Link className="btn small" href={`/ca/upload?clientId=${encodeURIComponent(client.id)}${workspaceId?`&workspaceId=${encodeURIComponent(workspaceId)}`:""}`}>Upload statement</Link>:<span className="muted">{client.deletion_started_at?"Deletion pending":"Archived"}</span>}{canManageClients&&<RowActions><button id={"delete-client-"+client.id} type="button" className="btn small client-delete-button" aria-label={"Delete "+client.name} disabled={saving||deleting||loading||!directoryReady} onClick={()=>{setDeleteTarget(client);setDeleteError("");setMessage("")}}><Trash2 size={14} aria-hidden="true"/> {client.deletion_started_at?"Resume deletion":"Delete"}</button></RowActions>}</div></td></tr>)}</tbody></table></TableFrame>}
   </section>
   {canManageClients&&<aside className={styles.clientEditor} aria-label="Add a client"><details className="ca-create-panel" open={clients.length===0}><summary>Add client</summary><form onSubmit={create} className="card form-stack" aria-busy={saving}>
    <label>Client name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Client name" maxLength={200} required/></label><label>Client email <span className="muted">(optional)</span><input value={email} onChange={e=>setEmail(e.target.value)} placeholder="client@example.com" type="email" maxLength={320}/></label><button className="btn primary" disabled={saving||loading||!directoryReady||deleting}>{saving?"Creating…":"Create client"}</button>
   </form></details></aside>}
  </div>
 </main>;
}
