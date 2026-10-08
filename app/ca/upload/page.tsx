"use client";
import PageHeader from '@/app/components/PageHeader';
import {workspaceCookieValue} from "@/lib/ca-workspace-request";
import {useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import AppNav from "../../components/AppNav";
import Upload from "../../upload/page";

type Client={id:string;name:string;status:string;deletion_started_at?:string|null};
export default function CAUploadPage(){
 const [clients,setClients]=useState<Client[]>([]),[selected,setSelected]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true),[workspaceId,setWorkspaceId]=useState("");
 useEffect(()=>{const params=new URLSearchParams(window.location.search);const id=params.get("workspaceId")||workspaceCookieValue(document.cookie);setWorkspaceId(id);const qs=id?`?workspaceId=${encodeURIComponent(id)}`:"";fetch("/api/ca/clients"+qs,{cache:"no-store"}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||"Could not load clients.");setClients(data.clients||[]);const initial=params.get("clientId");if(initial&&(data.clients||[]).some((c:Client)=>c.id===initial&&c.status==="active"&&!c.deletion_started_at))setSelected(initial)}).catch(e=>setError(e.message)).finally(()=>setLoading(false))},[]);
 return <main className="page ca-page"><AppNav/><section className="workspace-upload"><PageHeader><div><h1>Upload client statements</h1><p className="muted">Choose a client, then add their statement files.</p></div></PageHeader>{loading?<p className="muted">Loading clients…</p>:error?<p className="status warn">{error}</p>:clients.filter(c=>c.status==="active"&&!c.deletion_started_at).length?<><label className="client-pick">Client<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a client</option>{clients.filter(c=>c.status==="active"&&!c.deletion_started_at).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{selected&&workspaceId?<Upload key={selected} caContext={{workspaceId,clientId:selected}}/>:<p className="muted">Select a client to choose their statement.</p>}</>:<div className="card"><h2>No active clients yet</h2><p>Add a client to make sure each statement has the right owner.</p><Link className="btn primary" href="/ca/clients">Add a client ↗</Link></div>}</section></main>;
}

