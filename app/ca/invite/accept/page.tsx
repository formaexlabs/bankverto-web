"use client";
import {Suspense,useState} from "react";
import {useRouter,useSearchParams} from "next/navigation";

function AcceptInviteContent(){
 const q=useSearchParams(),token=q.get("token")||"",r=useRouter();const [state,setState]=useState("ready"),[error,setError]=useState("");
 async function accept(){setState("loading");const res=await fetch("/api/ca/invites/accept",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token})});const d=await res.json().catch(()=>({}));if(!res.ok){setError(d.error||"Could not accept invitation.");setState("error");return;}setState("done");setTimeout(()=>r.push("/ca/team"),400)}
 return <section className="card" style={{maxWidth:560,margin:"80px auto"}}><h1>Join Bankverto CA Workspace</h1>{state==="done"?<p>Invitation accepted. Opening your workspace…</p>:state==="error"?<><p className="error">{error}</p><p className="muted">Sign in with the invited email address and try again.</p></>:<><p className="muted">This invitation expires automatically and can only be used by the invited email.</p><button className="btn primary" disabled={!token||state==="loading"} onClick={accept}>{state==="loading"?"Accepting…":"Accept invitation"}</button></>}</section>
}

export default function AcceptInvite(){
 return <main className="page"><Suspense fallback={<section className="card" style={{maxWidth:560,margin:"80px auto"}}><p>Loading invitation…</p></section>}><AcceptInviteContent/></Suspense></main>
}
