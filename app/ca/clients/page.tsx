"use client";
import {formatDate} from "@/lib/display-date";
import AppNav from '../../components/AppNav';
import {FormEvent,useCallback,useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Client={id:string;name:string;email:string|null;status:string;created_at:string};
type Payload={clients?:Client[];error?:string};

export default function CAClientsPage(){
 const [clients,setClients]=useState<Client[]>([]);
 const [name,setName]=useState(""),[email,setEmail]=useState("");
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [workspaceId,setWorkspaceId]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const params=new URLSearchParams(window.location.search);
   const selected=params.get("workspaceId")||decodeURIComponent(document.cookie.match(/(?:^|; )bankverto_ca_workspace=([^;]*)/)?.[1]||"");
   setWorkspaceId(selected);
   const response=await fetch("/api/ca/clients"+window.location.search,{cache:"no-store"});
   const data=await response.json().catch(()=>({})) as Payload;
   if(!response.ok)throw Error(data.error||"Could not load clients.");
   setClients(data.clients||[]);
  }catch(e){setError(e instanceof Error?e.message:"Could not connect. Please retry.")}
  finally{setLoading(false)}
 },[]);
 useEffect(()=>{void load()},[load]);

 async function create(e:FormEvent){
  e.preventDefault();if(saving)return;setSaving(true);setError("");setMessage("");
  try{
   const response=await fetch("/api/ca/clients"+window.location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,email:email.trim()||null})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||"Could not create client.");
   setName("");setEmail("");setMessage("Client created.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not create client.")}
  finally{setSaving(false)}
 }

 return <main className="page ca-page"><AppNav/>
  <div className="section-head"><div><h1>Clients</h1><p className="muted">Add clients and open their statements.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/billing">Billing & usage</Link><Link className="btn" href="/ca/documents">Documents</Link></div></div>
  {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>void load()}>Retry</button></div>}
  {message&&<div role="status" className="status ok">{message}</div>}
  <details className="ca-create-panel" open={clients.length===0}><summary>Add client</summary><form onSubmit={create} className="card" aria-busy={saving} style={{display:"grid",gap:12,maxWidth:700,marginBottom:24}}>
<label>Client name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Client name" maxLength={200} required/></label><label>Client email <span className="muted">(optional)</span><input value={email} onChange={e=>setEmail(e.target.value)} placeholder="client@example.com" type="email" maxLength={320}/></label><button className="btn primary" disabled={saving||loading}>{saving?"Creating…":"Create client"}</button>
  </form></details>
  <section className="card" aria-busy={loading}><div className="section-head"><div><h2>Client directory</h2><p className="muted">Archived clients stay in history but cannot receive new uploads.</p></div><span className="muted">{clients.length} {clients.length===1?"client":"clients"}</span></div>
   {loading?<p role="status" className="muted">Loading clients…</p>:clients.length===0?<div className="empty-state"><h3>No clients yet</h3><p className="muted">Add the first client above before uploading client statements.</p></div>:<div className="table-wrap"><table className="mobile-card-table ca-clients-table"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Status</th><th scope="col">Added</th><th scope="col">Action</th></tr></thead><tbody>{clients.map(client=><tr key={client.id}><td data-label="Name"><strong>{client.name}</strong></td><td data-label="Email">{client.email||"—"}</td><td data-label="Status">{client.status.replaceAll("_"," ")}</td><td data-label="Added">{formatDate(client.created_at)}</td><td data-label="Action">{client.status==="active"?<Link className="btn small" href={`/ca/upload?clientId=${encodeURIComponent(client.id)}${workspaceId?`&workspaceId=${encodeURIComponent(workspaceId)}`:""}`}>Upload statement</Link>:<span className="muted">Archived</span>}</td></tr>)}</tbody></table></div>}
  </section>
 </main>;
}

