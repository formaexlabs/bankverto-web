"use client";
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import {formatDate} from "@/lib/display-date";
import FeatureAccess from "../../components/FeatureAccess";
import AppNav from '../../components/AppNav';
import {useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
import ConfirmAction from "../../components/ConfirmAction";
type Member={user_id:string;email:string|null;role:string;client_id:string|null;client_name:string|null;created_at:string};type Client={id:string;name:string};
export default function CATeam(){
 const [restricted,setRestricted]=useState(false);
 const [planRequired,setPlanRequired]=useState(false);
 const [team,setTeam]=useState<Member[]>([]),[clients,setClients]=useState<Client[]>([]),[error,setError]=useState(""),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState("");
 async function load(){setLoading(true);setError("");setRestricted(false);try{const [tr,cr]=await Promise.all([fetch("/api/ca/team"+window.location.search,{cache:"no-store"}),fetch("/api/ca/clients"+window.location.search,{cache:"no-store"})]);const td=await tr.json().catch(()=>({})),cd=await cr.json().catch(()=>({}));if(tr.status===403){setRestricted(true);setPlanRequired(td.code==="plan_required")}if(!tr.ok)setError(td.error||"Could not load team.");else setTeam(td.team||[]);if(cr.ok)setClients(cd.clients||[]);}catch{setError("Could not connect. Please retry.")}finally{setLoading(false)}}
 useEffect(()=>{load()},[]);
 async function assign(userId:string,clientId:string|null){setSaving(userId);setError("");setMessage("");try{const r=await fetch("/api/ca/team"+window.location.search,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId,clientId})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not update assignment.");setTeam(t=>t.map(m=>m.user_id===userId?{...m,client_id:clientId,client_name:clients.find(c=>c.id===clientId)?.name||null}:m));setMessage("Client assignment updated.")}catch(e){setError(e instanceof Error?e.message:"Could not save the assignment. Please retry.")}finally{setSaving("")}}
 async function remove(userId:string){if(saving)return false;setSaving(userId);setError("");setMessage("");try{const suffix=window.location.search+(window.location.search?"&":"?")+"userId="+encodeURIComponent(userId);const r=await fetch("/api/ca/team"+suffix,{method:"DELETE",signal:AbortSignal.timeout(30000)});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not remove member.");setTeam(t=>t.filter(m=>m.user_id!==userId));setMessage("Member removed from the workspace.");return true;}catch(e){setError(e instanceof Error?e.message:"Could not remove member. Please retry.");return false;}finally{setSaving("")}}
 return <main className="page ca-page"><AppNav /><PageHeader><div><h1>Team and assignments</h1><p className="muted">Manage workspace members and client assignments.</p></div><div className="section-actions"><CAWorkspaceSwitcher /><Link className="btn" href="/ca/clients">Clients</Link></div></PageHeader>
 {loading?<p role="status" className="muted">Checking practice access…</p>:restricted?<FeatureAccess feature="Team management" plan="CA Practice" description="Manage existing team members and their client assignments." planRequired={planRequired}/>:<>
 {error&&<div role="alert" className="status warn">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>}{message&&<div role="status" className="status ok">{message}</div>}
 <section className="card" aria-busy={loading}><h2>Members</h2>{loading?<p role="status" className="muted">Loading team members…</p>:team.length===0?<div className="empty-state"><h3>No team members</h3><p className="muted">Existing team members appear here.</p></div>:<TableFrame label="Team members" className="table-wrap"><table className="mobile-card-table ca-team-table"><thead><tr><th scope="col">Member</th><th scope="col">Role</th><th scope="col">Client</th><th scope="col">Joined</th><th scope="col">Actions</th></tr></thead><tbody>{team.map(m=><tr key={m.user_id}><td data-label="Member"><strong>{m.email||"Member"}</strong>{!m.email&&<div className="muted">{m.user_id.slice(0,8)}…</div>}</td><td data-label="Role">{m.role}</td><td data-label="Client">{["admin","owner"].includes(m.role)?<span className="muted">Practice manager</span>:<select aria-label={"Assigned client for "+(m.email||"member")} value={m.client_id||""} disabled={saving===m.user_id} onChange={e=>void assign(m.user_id,e.target.value||null)}><option value="">Unassigned</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}</td><td data-label="Joined">{formatDate(m.created_at)}</td><td data-label="Action">{!["admin","owner"].includes(m.role)?<ConfirmAction label="Remove" title="Remove this team member?" description="Their access to this CA workspace and assigned client records will end immediately." confirmLabel="Remove member" error={error} busy={saving===m.user_id} disabled={Boolean(saving&&saving!==m.user_id)} onConfirm={()=>remove(m.user_id)}/>:<span className="muted">—</span>}</td></tr>)}</tbody></table></TableFrame>}</section>
 </>}
 </main>
}

