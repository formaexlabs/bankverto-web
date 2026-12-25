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
 return <main className="page ca-page"><section className={"workspace-upload "+styles.upload} style={{display:"flex",flexDirection:"column",gap:16}}>
  <div className="workspace-card" style={{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:16}}>
   <div>
    <span className="caldera-chip-violet" style={{marginBottom:8}}>CA Practice</span>
    <h1 className="caldera-compact-heading">Upload client statements</h1>
    <p className="muted" style={{margin:"6px 0 0",fontSize:14}}>Choose a client, then add their statement files for extraction and TallyPrime review.</p>
   </div>
   <Link className="capsule-btn capsule-outline" style={{height:42,padding:"8px 18px",fontSize:14}} href="/ca/clients">Client Roster</Link>
  </div>
  {!bulkUpload&&<div className="status warn" role="status">Bulk upload is not included in {planName||"your current plan"}. Upload one statement at a time or <Link href={workspaceId?`/ca/upgrade?workspaceId=${encodeURIComponent(workspaceId)}`:"/ca/upgrade"}>choose a plan that includes bulk upload</Link>.</div>}
  {loading?<div className="workspace-card"><p className="muted" role="status" style={{margin:0}}>Loading clients…</p></div>:error?<div className="status warn" role="alert">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>:clients.filter(c=>c.status==="active"&&!c.deletion_started_at).length?<><div className="workspace-card" style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:16}}><div><h2 style={{fontSize:17,fontWeight:700,margin:"0 0 4px"}}>Client and practice</h2><p className="muted" style={{margin:0,fontSize:13}}>Choose the owner of the statement files before uploading.</p></div><label className="client-pick" style={{minWidth:260}}>Client<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a client</option>{clients.filter(c=>c.status==="active"&&!c.deletion_started_at).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>{selected&&workspaceId?<Upload key={selected} caContext={{workspaceId,clientId:selected}}/>:<div className="workspace-card"><p className="muted" style={{margin:0}}>Select a client above to choose their statement files.</p></div>}</>:<div className="workspace-card" style={{display:"flex",flexDirection:"column",alignItems:"flex-start",gap:12}}><h2 style={{fontSize:20,fontWeight:700,margin:0}}>No active clients yet</h2><p className="muted" style={{margin:0,fontSize:14}}>Add a client to make sure each statement has the right owner.</p><Link className="capsule-btn capsule-primary" href="/ca/clients">Add a client <ActionIcon name="external"/></Link></div>}</section></main>;
}

