"use client";
import ActionIcon from '@/app/components/ActionIcon';

import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceTasks.module.css';
import {validClientDirectory} from '@/lib/workspace-directory-contract';
import {workspaceCookieValue} from "@/lib/ca-workspace-request";
import {useCallback,useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import Upload from "../../upload/UploadClient";

type Client={id:string;name:string;status:string;deletion_started_at?:string|null};
export default function CAUploadPage(){
 const [clients,setClients]=useState<Client[]>([]),[selected,setSelected]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true),[workspaceId,setWorkspaceId]=useState("");
 const loadData=useCallback((signal?:AbortSignal)=>{const params=new URLSearchParams(window.location.search);
const id=params.get("workspaceId")||workspaceCookieValue(document.cookie);
const qs=id?`?workspaceId=${encodeURIComponent(id)}`:"";
const timeout=AbortSignal.timeout(15000);
return fetch("/api/ca/clients"+qs,{cache:"no-store",signal:signal?AbortSignal.any([signal,timeout]):timeout}).then(async (response)=>{
const data=await response.json();
if(!response.ok)throw new Error(data?.error||"Could not load clients.");
if(!validClientDirectory(data,id))throw new Error("The selected practice’s client directory could not be verified. Please retry.");
if(signal?.aborted)return;
setWorkspaceId(data.workspaceId);
setClients(data.clients);
setSelected("");
const initial=params.get("clientId");
if(initial&&(data.clients||[]).some((c:Client)=>c.id===initial&&c.status==="active"&&!c.deletion_started_at))setSelected(initial);
}).catch(reason=>{
   if(!signal?.aborted)setError(reason instanceof Error&&reason.name!=="TimeoutError"?reason.message:"Client loading timed out. Please retry.");
  }).finally(()=>{if(!signal?.aborted)setLoading(false)});},[]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");return loadData(...args)};
 useEffect(()=>{const controller=new AbortController();void loadData(controller.signal);return()=>controller.abort()},[loadData]);
 return <main className="page ca-page"><section className={"workspace-upload "+styles.upload}><PageHeader iconKey="upload" className={styles.header}><div><h1>Upload client statements</h1><p className="muted">Choose a client, then add their statement files.</p></div></PageHeader>{loading?<p className="muted" role="status">Loading clients…</p>:error?<div className="status warn" role="alert">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>:clients.filter(c=>c.status==="active"&&!c.deletion_started_at).length?<><div className={styles.clientContext}><div><h2>Client and practice</h2><p>Choose the owner of the statement files before uploading.</p></div><label className="client-pick">Client<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a client</option>{clients.filter(c=>c.status==="active"&&!c.deletion_started_at).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>{selected&&workspaceId?<Upload key={selected} caContext={{workspaceId,clientId:selected}}/>:<p className="muted">Select a client to choose their statement.</p>}</>:<div className="card"><h2>No active clients yet</h2><p>Add a client to make sure each statement has the right owner.</p><Link className="btn primary" href="/ca/clients">Add a client <ActionIcon name="external"/></Link></div>}</section></main>;
}

