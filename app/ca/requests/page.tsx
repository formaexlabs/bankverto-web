"use client";
import {formatDate} from "@/lib/display-date";
import AppNav from '../../components/AppNav';
import {FormEvent,useCallback,useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Client={id:string;name:string;status?:string};
type RequestItem={id:string;client_id:string;title:string;description:string|null;status:string;due_at:string|null;created_at:string;ca_clients?:{name:string}|null};

export default function CARequests(){
 const [restricted,setRestricted]=useState(false);
 const [items,setItems]=useState<RequestItem[]>([]),[clients,setClients]=useState<Client[]>([]);
 const [title,setTitle]=useState(""),[clientId,setClientId]=useState(""),[description,setDescription]=useState(""),[dueAt,setDueAt]=useState("");
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[updating,setUpdating]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");setRestricted(false);
  try{
   const suffix=window.location.search;
   const [requestsResponse,clientsResponse]=await Promise.all([fetch("/api/ca/requests"+suffix,{cache:"no-store"}),fetch("/api/ca/clients"+suffix,{cache:"no-store"})]);
   const [requestData,clientData]=await Promise.all([requestsResponse.json().catch(()=>({})),clientsResponse.json().catch(()=>({}))]);
   if(requestsResponse.status===403)setRestricted(true);if(!requestsResponse.ok)throw new Error(requestData.error||"Could not load requests.");
   if(!clientsResponse.ok)throw new Error(clientData.error||"Could not load clients.");
   setItems(requestData.requests||[]);setClients((clientData.clients||[]).filter((c:Client)=>c.status!=="archived"));
  }catch(e){setError(e instanceof Error?e.message:"Could not connect. Please retry.");}
  finally{setLoading(false)}
 },[]);
 useEffect(()=>{void load()},[load]);

 async function create(e:FormEvent){e.preventDefault();if(saving)return;setSaving(true);setError("");setMessage("");
  try{const r=await fetch("/api/ca/requests"+window.location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,clientId,description,dueAt:dueAt?new Date(dueAt+"T23:59:59").toISOString():null})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not create request.");setTitle("");setDescription("");setDueAt("");setMessage("Document request created.");await load()}
  catch(e){setError(e instanceof Error?e.message:"Could not create request.")}
  finally{setSaving(false)}
 }
 async function updateStatus(id:string,status:string){setUpdating(id);setError("");setMessage("");
  try{const r=await fetch("/api/ca/requests"+window.location.search,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,status})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not update request.");setMessage("Request updated.");await load()}
  catch(e){setError(e instanceof Error?e.message:"Could not update request.")}
  finally{setUpdating("")}
 }

 return <main className="page"><AppNav/>
  <div className="section-head"><div><div className="eyebrow">CA Workspace</div><h1>Document requests</h1><p className="muted">Track documents requested from clients and their completion status.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/clients">Clients</Link></div></div>
  {restricted?<section className="card"><h2>Access required</h2><p className="muted">{error}</p><Link className="btn" href={"/ca/billing"+(typeof window!=="undefined"?window.location.search:"")}>View practice plans</Link><Link className="btn" href="/workspaces">Switch workspace</Link></section>:<>
 {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>void load()}>Retry</button></div>}
  {message&&<div role="status" className="status ok">{message}</div>}
  <form className="card" onSubmit={create} aria-busy={saving} style={{display:"grid",gap:10,maxWidth:800,marginBottom:20}}><h2>New request</h2><input aria-label="Request title" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. April bank statement" maxLength={200} required/><select aria-label="Client" value={clientId} onChange={e=>setClientId(e.target.value)} required><option value="">Select client</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><textarea aria-label="Request details" value={description} onChange={e=>setDescription(e.target.value)} placeholder="Optional details" maxLength={2000}/><label>Due date<input type="date" value={dueAt} onChange={e=>setDueAt(e.target.value)}/></label><button className="btn primary" disabled={saving||loading}>{saving?"Creating…":"Create request"}</button></form>
  <section className="card" aria-busy={loading}><h2>Requests</h2>{loading?<p role="status" className="muted">Loading document requests…</p>:items.length===0?<div className="empty-state"><h3>No document requests</h3><p className="muted">Create a request above to track a missing client document.</p></div>:<div className="table-wrap"><table className="mobile-card-table ca-requests-table"><thead><tr><th>Client</th><th>Request</th><th>Status</th><th>Due</th><th>Created</th><th>Action</th></tr></thead><tbody>{items.map(x=><tr key={x.id}><td data-label="Client">{x.ca_clients?.name||"—"}</td><td data-label="Request"><strong>{x.title}</strong>{x.description&&<div className="muted">{x.description}</div>}</td><td data-label="Status">{x.status.replaceAll("_"," ")}</td><td data-label="Due">{x.due_at?formatDate(x.due_at):"—"}</td><td data-label="Created">{formatDate(x.created_at)}</td><td data-label="Action">{x.status!=="completed"&&x.status!=="cancelled"&&<button type="button" className="btn" disabled={updating===x.id} onClick={()=>void updateStatus(x.id,"completed")}>{updating===x.id?"Updating…":"Mark complete"}</button>}</td></tr>)}</tbody></table></div>}</section>
 </>}
 </main>;
}

