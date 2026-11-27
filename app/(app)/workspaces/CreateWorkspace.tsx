"use client";
import {useRouter} from "next/navigation";
import ActionIcon from '@/app/components/ActionIcon';
import {useId,useState} from "react";
export default function CreateWorkspace({onBusyChange,onCreated}:{onBusyChange?:(busy:boolean)=>void;onCreated?:()=>void}={}){
 const fieldId=useId();
 const router=useRouter();
 const [name,setName]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 async function create(e:React.FormEvent){e.preventDefault();if(loading)return;setLoading(true);onBusyChange?.(true);setError("");try{const r=await fetch("/api/ca/workspaces",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name})});const data=await r.json().catch(()=>({}));if(!r.ok||typeof data.workspaceId!=="string")throw new Error(data.error||"We could not confirm workspace creation. Check All workspaces before retrying to avoid a duplicate.");document.cookie=`bankverto_ca_workspace=${encodeURIComponent(data.workspaceId)}; Path=/; SameSite=Lax; Secure`;onCreated?.();router.push(`/ca?workspaceId=${encodeURIComponent(data.workspaceId)}`)}catch(e){setError(e instanceof Error?e.message:"We could not confirm workspace creation. Check All workspaces before retrying.");setLoading(false);onBusyChange?.(false)}}
 return <form className="workspace-create" onSubmit={create}><label htmlFor={fieldId}>Practice name</label><input id={fieldId} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Sharma & Associates" required minLength={2} maxLength={100}/>{error&&<p className="status warn" role="alert">{error}</p>}<button className="btn primary" disabled={loading} type="submit">{loading?"Creating workspace…":"Create workspace"}<ActionIcon name="external"/></button></form>;
}
