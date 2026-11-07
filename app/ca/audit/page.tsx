"use client";
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import {formatDateTime} from "@/lib/display-date";
import {useCallback,useEffect,useMemo,useState} from "react";
import FeatureAccess from "../../components/FeatureAccess";
import Link from "../CAWorkspaceLink";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type AuditEvent={id:number|string;actor_id:string|null;actor:string;action:string;entity_type:string|null;entity_id:string|null;metadata:Record<string,unknown>|null;created_at:string};
type Payload={workspace?:{id:string;name:string};events?:AuditEvent[];nextBeforeId?:string|null;error?:string;code?:string};

const label=(value:string)=>value.replaceAll("_"," ").replaceAll("."," ").replace(/\b\w/g,c=>c.toUpperCase());
function details(metadata:Record<string,unknown>|null){
 if(!metadata||!Object.keys(metadata).length)return "—";
 return Object.entries(metadata).slice(0,5).map(([key,value])=>`${label(key)}: ${value==null?"—":typeof value==="object"?JSON.stringify(value):String(value)}`).join(" · ");
}

export default function CAAuditPage(){
 const [restricted,setRestricted]=useState(false);
 const [planRequired,setPlanRequired]=useState(false);
 const [events,setEvents]=useState<AuditEvent[]>([]),[cursor,setCursor]=useState<string|null>(null),[loading,setLoading]=useState(true),[more,setMore]=useState(false),[error,setError]=useState(""),[search,setSearch]=useState("");
 const loadData=useCallback((beforeId?:string,append=false)=>{const params=new URLSearchParams(window.location.search);
params.set("limit","100");
if(beforeId)params.set("beforeId",beforeId);
return fetch(`/api/ca/audit?${params.toString()}`,{cache:"no-store"}).then(async (response)=>{
const payload=await response.json().catch(()=>({})) as Payload;
if(response.status===403){setRestricted(true);setPlanRequired(payload.code==="plan_required")}
if(!response.ok)throw Error(payload.error||"Could not load audit history.");
setEvents(current=>append?[...current,...(payload.events||[])]:payload.events||[]);
setCursor(payload.nextBeforeId||null);
}).catch(e=>{setError(e instanceof Error?e.message:"Could not connect. Please retry.");}).finally(()=>{setLoading(false);setMore(false);});},[]);
 const load=(...args:Parameters<typeof loadData>)=>{args[1]?setMore(true):setLoading(true);setError("");setRestricted(false);return loadData(...args)};
 useEffect(()=>{void loadData()},[loadData]);
 const visible=useMemo(()=>{const q=search.trim().toLowerCase();if(!q)return events;return events.filter(e=>[e.action,e.actor,e.entity_type,e.entity_id,details(e.metadata)].some(v=>String(v||"").toLowerCase().includes(q)))},[events,search]);

 return <main className="page ca-page">
  <PageHeader iconKey="audit"><div><h1>Activity history</h1><p className="muted">See changes to practice access, transaction reviews and settings.</p></div><CAWorkspaceSwitcher/></PageHeader>
  {loading?<p role="status" className="muted">Checking practice access…</p>:restricted?<FeatureAccess feature="Activity history" plan="CA Solo" description="Review who changed client records and when." planRequired={planRequired}/>:<section className="card">
   <div className="section-head"><div><h2>Workspace activity</h2><p className="muted">The latest changes appear first. Only practice managers can view this history.</p></div><label>Search<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Action, actor or record"/></label></div>
   {error&&<div className="status warn" role="alert">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>}
   {loading?<p role="status" className="muted">Loading audit history…</p>:visible.length===0?<div className="empty-state"><h3>{events.length?"No matching events":"No audit events yet"}</h3><p className="muted">{events.length?`No events match “${search}”.`:"Controlled workspace actions will appear here."}</p>{search&&<button type="button" className="btn" onClick={()=>setSearch('')}>Clear search</button>}</div>:<TableFrame label="Audit trail" className="table-wrap"><table className="mobile-card-table ca-audit-table"><thead><tr><th scope="col">Time</th><th scope="col">Actor</th><th scope="col">Action</th><th scope="col">Record</th><th scope="col">Details</th></tr></thead><tbody>{visible.map(event=><tr key={String(event.id)}><td data-label="Time">{formatDateTime(event.created_at)}</td><td data-label="Actor">{event.actor}</td><td data-label="Action">{label(event.action)}</td><td data-label="Record">{event.entity_type?label(event.entity_type):"—"}{event.entity_id?<div className="muted">{event.entity_id.slice(0,8)}…</div>:null}</td><td data-label="Details" className="muted">{details(event.metadata)}</td></tr>)}</tbody></table></TableFrame>}
   {cursor&&!search&&<button className="btn" disabled={more} onClick={()=>void load(cursor,true)}>{more?"Loading…":"Load older activity"}</button>}
  </section>}
 </main>;
}

