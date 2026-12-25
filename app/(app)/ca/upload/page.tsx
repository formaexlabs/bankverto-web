"use client";
import ActionIcon from '@/app/components/ActionIcon';
import styles from '@/app/components/WorkspaceTasks.module.css';
import {validClientDirectory} from '@/lib/workspace-directory-contract';
import {workspaceCookieValue} from "@/lib/ca-workspace-request";
import {useCallback,useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import Upload from "../../upload/UploadClient";

type Client={id:string;name:string;status:string;deletion_started_at?:string|null};
export default function CAUploadPage(){
 const [clients,setClients]=useState<Client[]>([]),[selected,setSelected]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true),[workspaceId,setWorkspaceId]=useState(""),[bulkUpload,setBulkUpload]=useState(false),[planName,setPlanName]=useState("");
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
fetch(`/api/upload/allowance?scope=ca&workspaceId=${encodeURIComponent(data.workspaceId)}`,{cache:"no-store",signal}).then(r=>r.ok?r.json():null).then(a=>{if(!signal?.aborted&&a){setBulkUpload(a.bulkUpload===true);setPlanName(typeof a.planName==="string"?a.planName:"")}}).catch(()=>{});
}).catch(reason=>{
   if(!signal?.aborted)setError(reason instanceof Error&&reason.name!=="TimeoutError"?reason.message:"Client loading timed out. Please retry.");
  }).finally(()=>{if(!signal?.aborted)setLoading(false)});},[]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");return loadData(...args)};
 useEffect(()=>{const controller=new AbortController();void loadData(controller.signal);return()=>controller.abort()},[loadData]);
 return <main className="page ca-page"><section className={"workspace-upload ca-stack "+styles.upload}>
  <div className="workspace-card ca-card-row">
   <div>
    <span className="caldera-chip-violet ca-chip-mb">CA Practice</span>
    <h1 className="caldera-compact-heading">Upload client statements</h1>
    <p className="muted ca-card-subtitle-lg">Choose a client, then add their statement files for extraction and TallyPrime review.</p>
   </div>
   <Link className="capsule-btn capsule-outline ca-upload-link" href="/ca/clients">Client Roster</Link>
  </div>
  {!bulkUpload&&<div className="status warn" role="status">Bulk upload is not included in {planName||"your current plan"}. Upload one statement at a time or <Link href={workspaceId?`/ca/upgrade?workspaceId=${encodeURIComponent(workspaceId)}`:"/ca/upgrade"}>choose a plan that includes bulk upload</Link>.</div>}
  {loading?<div className="workspace-card"><p className="muted ca-mb-0" role="status">Loading clients…</p></div>:error?<div className="status warn" role="alert">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>:clients.filter(c=>c.status==="active"&&!c.deletion_started_at).length?<><div className="workspace-card ca-card-row"><div><h2 className="ca-card-title-17">Client and practice</h2><p className="muted ca-card-subtitle">Choose the owner of the statement files before uploading.</p></div><label className="client-pick ca-upload-pick">Client<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a client</option>{clients.filter(c=>c.status==="active"&&!c.deletion_started_at).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>{selected&&workspaceId?<Upload key={selected} caContext={{workspaceId,clientId:selected}}/>:<div className="workspace-card"><p className="muted ca-mb-0">Select a client above to choose their statement files.</p></div>}</>:<div className="workspace-card ca-upload-empty"><h2 className="ca-card-title-20">No active clients yet</h2><p className="muted ca-card-subtitle-lg">Add a client to make sure each statement has the right owner.</p><Link className="capsule-btn capsule-primary" href="/ca/clients">Add a client <ActionIcon name="external"/></Link></div>}</section></main>;
}

