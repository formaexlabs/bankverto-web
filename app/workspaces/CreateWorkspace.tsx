"use client";
import {useState} from "react";
export default function CreateWorkspace(){
 const [name,setName]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 async function create(e:React.FormEvent){e.preventDefault();setLoading(true);setError("");try{const r=await fetch("/api/ca/workspaces",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name})});const data=await r.json();if(!r.ok)throw new Error(data.error||"Could not create workspace.");document.cookie=`bankverto_ca_workspace=${encodeURIComponent(data.workspaceId)}; Path=/; SameSite=Lax; Secure`;window.location.href=`/ca?workspaceId=${encodeURIComponent(data.workspaceId)}`}catch(e){setError(e instanceof Error?e.message:"Could not create workspace.");setLoading(false)}}
 return <form className="workspace-create" onSubmit={create}><label htmlFor="ca-name">Create a CA practice workspace</label><div><input id="ca-name" value={name} onChange={e=>setName(e.target.value)} placeholder="Practice name" required minLength={2} maxLength={100}/><button className="btn primary" disabled={loading} type="submit">{loading?"Creating…":"Create workspace ↗"}</button></div>{error&&<p className="status warn" role="alert">{error}</p>}</form>;
}
