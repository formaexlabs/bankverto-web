"use client";
import AppNav from '../../components/AppNav';
import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
type Invite={id:string;email:string;role:string;expires_at:string;accepted_at:string|null;created_at:string};
export default function CAInvites(){
 const [items,setItems]=useState<Invite[]>([]),[email,setEmail]=useState(""),[link,setLink]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 async function load(){setLoading(true);try{const r=await fetch("/api/ca/invites"+window.location.search,{cache:"no-store"});const d=await r.json().catch(()=>({}));if(r.ok)setItems(d.invites||[]);else setError(d.error||"Could not load invitations.");}catch{setError("Could not load invitations. Please retry.")}finally{setLoading(false)}}
 useEffect(()=>{load()},[]);
 async function create(e:React.FormEvent){e.preventDefault();setSaving(true);setError("");setLink("");try{const r=await fetch("/api/ca/invites"+window.location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,role:"user"})});const d=await r.json().catch(()=>({}));setSaving(false);if(!r.ok){setError(d.error||"Could not create invitation.");return;}setEmail("");setLink(d.inviteUrl);setItems(x=>[d.invite,...x])}catch{setError("The connection was interrupted. Check invitation history before trying again.")}finally{setSaving(false)}}
 return <main className="page"><AppNav /><div className="section-head"><div><h1>Team Invitations</h1><p className="muted">Create secure, seven-day invitation links for CA Workspace members.</p></div><div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher /><Link className="btn" href="/ca/team">Team</Link><Link className="btn" href="/dashboard">Dashboard</Link></div></div>
 <form onSubmit={create} className="card" style={{display:"grid",gap:12,maxWidth:700,marginBottom:24}}><h2>Invite member</h2><input aria-label="Invitee email" type="email" required maxLength={320} value={email} onChange={e=>setEmail(e.target.value)} placeholder="team.member@example.com"/><button className="btn" disabled={saving}>{saving?"Creating…":"Create invitation"}</button>{link&&<div><p className="muted">Copy this link now; the token is not stored in plaintext.</p><input aria-label="Invitation link" readOnly value={link} onFocus={e=>e.currentTarget.select()}/></div>}{error&&<p className="error">{error}</p>}</form>
 <section className="card"><h2>Invitation history</h2>{loading?<p className="muted">Loading…</p>:items.length===0?<p className="muted">No invitations.</p>:<div className="table-wrap"><table><thead><tr><th>Email</th><th>Status</th><th>Expires</th></tr></thead><tbody>{items.map(i=><tr key={i.id}><td>{i.email}</td><td>{i.accepted_at?"Accepted":new Date(i.expires_at).getTime()<Date.now()?"Expired":"Pending"}</td><td>{new Date(i.expires_at).toLocaleString()}</td></tr>)}</tbody></table></div>}</section>
 </main>
}
