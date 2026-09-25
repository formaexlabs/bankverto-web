"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import AppNav from "../../components/AppNav";

type Client={id:string;name:string;status:string};
export default function CAUploadPage(){
 const [clients,setClients]=useState<Client[]>([]),[selected,setSelected]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{const workspaceId=new URLSearchParams(window.location.search).get("workspaceId")||decodeURIComponent(document.cookie.match(/(?:^|; )bankverto_ca_workspace=([^;]*)/)?.[1]||"");const qs=workspaceId?`?workspaceId=${encodeURIComponent(workspaceId)}`:"";fetch("/api/ca/clients"+qs,{cache:"no-store"}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||"Could not load clients.");setClients(data.clients||[])}).catch(e=>setError(e.message)).finally(()=>setLoading(false))},[]);
 const workspaceId=typeof document!=="undefined"?new URLSearchParams(window.location.search).get("workspaceId")||decodeURIComponent(document.cookie.match(/(?:^|; )bankverto_ca_workspace=([^;]*)/)?.[1]||""):"";
 const destination=`/upload?ca=1&workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(selected)}`;
 return <main className="page"><AppNav/><section className="workspace-upload"><span className="eyebrow">CA workspace / intake</span><h1>Upload for a client.</h1><p className="muted">Choose a client first. The document and its processing history will belong to this CA workspace.</p>{loading?<p className="muted">Loading clients…</p>:error?<p className="status warn">{error}</p>:clients.filter(c=>c.status==="active").length?<><label className="client-pick">Client<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a client</option>{clients.filter(c=>c.status==="active").map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><Link aria-disabled={!selected} className={`btn primary ${!selected?"disabled-link":""}`} tabIndex={selected?0:-1} href={selected?destination:"/ca/upload"}>Continue to secure upload ↗</Link></>:<div className="card"><h2>No active clients yet</h2><p>Add a client to make sure each statement has the right owner.</p><Link className="btn primary" href="/ca/clients">Add a client ↗</Link></div>}</section></main>;
}
