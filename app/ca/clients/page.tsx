"use client";
import AppNav from '../../components/AppNav';
import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Client={id:string;name:string;email:string|null;status:string;created_at:string};

export default function CAClientsPage(){
 const [clients,setClients]=useState<Client[]>([]);
 const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false);
 async function load(){setLoading(true);const r=await fetch("/api/ca/clients"+window.location.search,{cache:"no-store"});const d=await r.json().catch(()=>({}));if(r.ok)setClients(d.clients||[]);else setError(d.error||"Could not load clients.");setLoading(false);}
 useEffect(()=>{load()},[]);
 async function create(e:React.FormEvent){e.preventDefault();setError("");setSaving(true);const r=await fetch("/api/ca/clients"+window.location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,email:email||null})});const d=await r.json().catch(()=>({}));setSaving(false);if(!r.ok){setError(d.error||"Could not create client.");return;}setName("");setEmail("");setClients(x=>[d.client,...x]);}
 return <main className="page"><AppNav /><div className="section-head"><div><div className="eyebrow">CA Workspace</div><h1>CA Clients</h1><p className="muted">Manage clients and keep their statements isolated to the correct client record.</p></div><div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher /><Link className="btn" href="/ca/billing">Billing & usage</Link><Link className="btn" href="/dashboard">Dashboard</Link></div></div>
 <form onSubmit={create} className="card" style={{display:"grid",gap:12,maxWidth:700,marginBottom:24}}>
  <h2>Add client</h2><input aria-label="Client name" value={name} onChange={e=>setName(e.target.value)} placeholder="Client name" maxLength={200} required/><input aria-label="Client email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Client email (optional)" type="email" maxLength={320}/><button className="btn" disabled={saving}>{saving?"Creating…":"Create client"}</button>{error&&<p className="error">{error}</p>}
 </form>
 <section className="card"><h2>Clients</h2>{loading?<p className="muted">Loading…</p>:clients.length===0?<p className="muted">No clients yet.</p>:<div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Actions</th></tr></thead><tbody>{clients.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.email||"—"}</td><td>{c.status}</td><td>{c.status==="active"?<Link className="btn" href={`/upload?ca=1&clientId=${encodeURIComponent(c.id)}&workspaceId=${encodeURIComponent(new URLSearchParams(window.location.search).get("workspaceId")||decodeURIComponent(document.cookie.match(/(?:^|; )bankverto_ca_workspace=([^;]*)/)?.[1]||""))}`}>Upload statement</Link>:null}</td></tr>)}</tbody></table></div>}</section>
 </main>
}
