"use client";
import AppNav from '../../components/AppNav';
import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
type Member={user_id:string;email:string|null;role:string;client_id:string|null;client_name:string|null;created_at:string};type Client={id:string;name:string};
export default function CATeam(){
 const [team,setTeam]=useState<Member[]>([]),[clients,setClients]=useState<Client[]>([]),[error,setError]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState("");
 async function load(){setLoading(true);setError("");try{const [tr,cr]=await Promise.all([fetch("/api/ca/team"+window.location.search,{cache:"no-store"}),fetch("/api/ca/clients"+window.location.search,{cache:"no-store"})]);const td=await tr.json().catch(()=>({})),cd=await cr.json().catch(()=>({}));if(!tr.ok)setError(td.error||"Could not load team.");else setTeam(td.team||[]);if(cr.ok)setClients(cd.clients||[]);}catch{setError("Could not connect. Please retry.")}finally{setLoading(false)}}
 useEffect(()=>{load()},[]);
 async function assign(userId:string,clientId:string|null){setSaving(userId);setError("");try{const r=await fetch("/api/ca/team"+window.location.search,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId,clientId})});const d=await r.json().catch(()=>({}));if(!r.ok)setError(d.error||"Could not update assignment.");else setTeam(t=>t.map(m=>m.user_id===userId?{...m,client_id:clientId,client_name:clients.find(c=>c.id===clientId)?.name||null}:m));}catch{setError("Could not save the assignment. Please retry.")}finally{setSaving("")}}
 return <main className="page"><AppNav /><div className="section-head"><div><h1>CA Team</h1><p className="muted">Manage workspace members and client assignments.</p></div><div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher /><Link className="btn" href="/ca/clients">Clients</Link><Link className="btn" href="/dashboard">Dashboard</Link></div></div>
 <section className="card"><h2>Members</h2>{error&&<div role="alert" className="status warn">{error} <button className="btn small" onClick={load}>Retry</button></div>}{loading?<p className="muted">Loading…</p>:<div className="table-wrap"><table><thead><tr><th>Member</th><th>Role</th><th>Client</th><th>Joined</th></tr></thead><tbody>{team.map(m=><tr key={m.user_id}><td><strong>{m.email||"Member"}</strong>{!m.email&&<div className="muted">{m.user_id.slice(0,8)}…</div>}</td><td>{m.role}</td><td>{["admin","owner"].includes(m.role)?<span className="muted">Owner</span>:<select aria-label="Assigned client" value={m.client_id||""} disabled={saving===m.user_id} onChange={e=>assign(m.user_id,e.target.value||null)}><option value="">Unassigned</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}</td><td>{new Date(m.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</section>
 </main>
}
