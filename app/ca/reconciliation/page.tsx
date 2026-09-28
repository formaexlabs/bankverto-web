"use client";
import {formatDecimal} from '@/lib/decimal-format';
import AppNav from '../../components/AppNav';
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";
import {directionLabel,railLabel,typeLabel} from "@/lib/transaction-identity";

type Item={id:string;transaction_id:string;status:string;note:string|null;transactions?:{transaction_date:string;merchant_name:string|null;description:string|null;transaction_label:string|null;transaction_type:string|null;payment_rail:string|null;direction:string;amount:string;currency:string}|null};

export default function CAReconciliation(){
 const [items,setItems]=useState<Item[]>([]),[filter,setFilter]=useState("open"),[error,setError]=useState(""),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[updating,setUpdating]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const params=new URLSearchParams(window.location.search);params.set("status",filter);
   const response=await fetch("/api/ca/reconciliation?"+params.toString(),{cache:"no-store"});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||"Could not load reconciliation queue.");
   setItems(data.items||[]);
  }catch(e){setError(e instanceof Error?e.message:"Could not connect. Please retry.")}
  finally{setLoading(false)}
 },[filter]);
 useEffect(()=>{void load()},[load]);

 async function resolve(id:string,status:"matched"|"ignored"){
  if(updating)return;setUpdating(id);setError("");setMessage("");
  try{
   const response=await fetch("/api/ca/reconciliation"+window.location.search,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,status})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||"Could not update item.");
   setMessage(status==="matched"?"Reconciliation item matched.":"Reconciliation item ignored with its audit trail preserved.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not update item.")}
  finally{setUpdating("")}
 }

 return <main className="page"><AppNav/>
  <div className="section-head"><div><div className="eyebrow">CA Workspace</div><h1>Reconciliation</h1><p className="muted">Resolve transaction exceptions without altering the preserved source evidence.</p></div><div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/review">Review queue</Link><Link className="btn" href="/ca/ledger">Ledger mapping</Link></div></div>
  {error&&<div role="alert" className="status warn">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>}{message&&<div role="status" className="status ok">{message}</div>}
  <div className="filters" role="group" aria-label="Reconciliation status"><button type="button" aria-pressed={filter==="open"} className={filter==="open"?"btn primary":"btn"} onClick={()=>setFilter("open")}>Open</button><button type="button" aria-pressed={filter==="matched"} className={filter==="matched"?"btn primary":"btn"} onClick={()=>setFilter("matched")}>Matched</button><button type="button" aria-pressed={filter==="ignored"} className={filter==="ignored"?"btn primary":"btn"} onClick={()=>setFilter("ignored")}>Ignored</button></div>
  <section className="card" aria-busy={loading}>{loading?<p role="status" className="muted">Loading reconciliation items…</p>:items.length===0?<div className="empty-state"><h2>No {filter} reconciliation items</h2><p className="muted">{filter==="open"?"There are no unresolved reconciliation exceptions in this workspace.":"No items have this reconciliation status."}</p></div>:<div className="table-wrap"><table><thead><tr><th>Date</th><th>Counterparty / evidence</th><th>What happened</th><th>Amount</th><th>Status</th><th>Note</th><th>Action</th></tr></thead><tbody>{items.map(x=>{const t=x.transactions;return <tr key={x.id}><td>{t?.transaction_date||"—"}</td><td>{t?.merchant_name||t?.description||"—"}</td><td><div className="transaction-meaning"><strong>{t?.transaction_label||directionLabel(t?.direction)}</strong><span><i>{railLabel(t?.payment_rail)}</i><i>{typeLabel(t?.transaction_type)}</i></span></div></td><td><div className={"ledger-amount "+(t?.direction||"")}><strong>{t?.direction==="debit"?"−":"+"}{t?.currency||"XXX"} {formatDecimal(t?.amount??"0")}</strong><span>{directionLabel(t?.direction)}</span></div></td><td>{x.status}</td><td>{x.note||"—"}</td><td>{x.status==="open"?<span style={{display:"flex",gap:6,flexWrap:"wrap"}}><button type="button" className="btn small" disabled={updating===x.id} onClick={()=>void resolve(x.id,"matched")}>{updating===x.id?"Saving…":"Match"}</button><button type="button" className="btn small" disabled={updating===x.id} onClick={()=>void resolve(x.id,"ignored")}>{updating===x.id?"Saving…":"Ignore"}</button></span>:<span className="muted">Resolved</span>}</td></tr>})}</tbody></table></div>}</section>
 </main>;
}
