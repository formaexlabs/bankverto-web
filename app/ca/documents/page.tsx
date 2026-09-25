"use client";
import AppNav from '../../components/AppNav';
import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Client={id:string;name:string;email:string|null;status:string};
type Doc={id:string;original_filename:string;status:string;page_count:number|null;created_at:string;client_documents?:Array<{client_id:string;ca_clients:Client|null}>};

export default function CADocumentsPage(){
 const [docs,setDocs]=useState<Doc[]>([]); const [clients,setClients]=useState<Client[]>([]); const [filter,setFilter]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(true); const [assigning,setAssigning]=useState("");
 async function load(){setLoading(true);const [dr,cr]=await Promise.all([fetch(filter?`/api/ca/documents?clientId=${encodeURIComponent(filter)}&workspaceId=${encodeURIComponent(new URLSearchParams(window.location.search).get("workspaceId")||"")}`:"/api/ca/documents"+window.location.search,{cache:"no-store"}),fetch("/api/ca/clients"+window.location.search,{cache:"no-store"})]);const d=await dr.json().catch(()=>({}));const c=await cr.json().catch(()=>({}));if(dr.ok)setDocs(d.documents||[]);else setError(d.error||"Could not load documents.");if(cr.ok)setClients(c.clients||[]);setLoading(false)}
 useEffect(()=>{load()},[filter]);
 async function assign(documentId:string,clientId:string){if(!clientId)return;setError("");setAssigning(documentId);const r=await fetch("/api/ca/documents"+window.location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({documentId,clientId})});if(!r.ok){const d=await r.json().catch(()=>({}));setError(d.error||"Could not assign document.");setAssigning("");return}setAssigning("");load()}
 return <main className="page"><AppNav /><div className="section-head"><div><div className="eyebrow">CA Workspace</div><h1>Client documents</h1><p className="muted">Every CA document is scoped to this workspace and can be assigned to one or more active clients.</p></div><div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher /><Link className="btn" href="/ca/clients">Clients</Link><Link className="btn" href="/ca/billing">Billing</Link><Link className="btn" href="/upload">Personal upload</Link></div></div>
 <div className="card" style={{marginBottom:16}}><label>Filter by client <select value={filter} onChange={e=>setFilter(e.target.value)} style={{marginLeft:8}}><option value="">All clients</option>{clients.filter(c=>c.status==="active").map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
 {error&&<div className="status warn" style={{marginBottom:16}}>{error}</div>}
 <section className="card">{loading?<p className="muted">Loading…</p>:docs.length===0?<p className="muted">No CA documents found.</p>:<div className="table-wrap"><table><thead><tr><th>File</th><th>Status</th><th>Pages</th><th>Client</th><th>Uploaded</th></tr></thead><tbody>{docs.map(d=>{const current=d.client_documents?.[0]?.ca_clients;return <tr key={d.id}><td>{d.original_filename}</td><td>{d.status}</td><td>{d.page_count??"—"}</td><td><select aria-label="Assigned client" value={current?.id||""} disabled={assigning===d.id} onChange={e=>assign(d.id,e.target.value)}><option value="">Unassigned</option>{clients.filter(c=>c.status==="active").map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></td><td>{new Date(d.created_at).toLocaleString()}</td></tr>})}</tbody></table></div>}</section>
 </main>
}

