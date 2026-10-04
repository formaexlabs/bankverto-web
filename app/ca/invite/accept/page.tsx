"use client";
import {Suspense,useState} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import Link from "next/link";

function AcceptInviteContent(){
 const q=useSearchParams(),token=q.get("token")||"",r=useRouter();const [state,setState]=useState("ready"),[error,setError]=useState("");
 if(!token)return <section className="card" style={{maxWidth:560,margin:"80px auto"}}><h1>Invitation link missing</h1><p className="muted">Open the complete invitation link sent by your practice administrator. This address does not contain an invitation token.</p><Link className="btn" href="/workspaces">Open your workspaces</Link></section>;
 async function accept(){if(state==="loading")return;setState("loading");setError("");try{const res=await fetch("/api/ca/invites/accept",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token})});const d=await res.json().catch(()=>({}));if(!res.ok){setError(d.error||"Could not accept invitation.");setState("error");return;}if(typeof d.workspaceId!=="string")throw Error("Workspace could not be opened.");document.cookie=`bankverto_ca_workspace=${encodeURIComponent(d.workspaceId)}; Path=/; SameSite=Lax${window.location.protocol==="https:"?"; Secure":""}`;setState("done");r.replace(`/ca?workspaceId=${encodeURIComponent(d.workspaceId)}`)}catch{setError("Could not connect. Your invitation is saved; please retry.");setState("error")}}
 return <section className="card" style={{maxWidth:560,margin:"80px auto"}}><h1>Join Bankverto CA Workspace</h1>{state==="done"?<p>Invitation accepted. Opening your workspace…</p>:state==="error"?<><p className="error">{error}</p><p className="muted">Use the invited email address. You can retry if the connection was interrupted.</p><button className="btn primary" disabled={!token} onClick={accept}>Retry invitation</button></>:<><p className="muted">This invitation expires automatically and can only be used by the invited email.</p><button className="btn primary" disabled={!token||state==="loading"} onClick={accept}>{state==="loading"?"Accepting…":"Accept invitation"}</button></>}</section>
}

export default function AcceptInvite(){
 return <main className="page"><Suspense fallback={<section className="card" style={{maxWidth:560,margin:"80px auto"}}><p>Loading invitation…</p></section>}><AcceptInviteContent/></Suspense></main>
}
