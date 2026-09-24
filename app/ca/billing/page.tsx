"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Usage={plan_code:string|null;plan_name:string|null;page_limit:number|null;pages_used:number;payg_balance:number;seat_limit:number|null;seats_used:number;client_limit:number|null;clients_used:number;subscription_status:string;current_period_end:string|null;cancel_at_period_end:boolean};
type Ledger={id:string;pages_delta:number;reason:string;expires_at:string|null;created_at:string};
type Subscription={id:string;status:string;cancel_at_period_end:boolean;razorpay_subscription_id:string|null};

export default function CABillingPage(){
 const [usage,setUsage]=useState<Usage|null>(null); const [subscription,setSubscription]=useState<Subscription|null>(null); const [ledger,setLedger]=useState<Ledger[]>([]); const [error,setError]=useState(""); const [loading,setLoading]=useState(true); const [cancelling,setCancelling]=useState(false);
 async function load(){setLoading(true);const r=await fetch("/api/ca/billing"+window.location.search,{cache:"no-store"});const d=await r.json().catch(()=>({}));if(r.ok){setUsage(d.usage);setSubscription(d.subscription);setLedger(d.ledger||[])}else setError(d.error||"Could not load CA billing.");setLoading(false)}
 useEffect(()=>{load()},[]);
 async function cancel(){if(!subscription||!confirm("Cancel this CA subscription at the end of the current billing period?"))return;setCancelling(true);setError("");const r=await fetch("/api/billing/cancel-subscription",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({subscriptionId:subscription.id})});const d=await r.json().catch(()=>({}));if(!r.ok&&r.status!==202)setError(d.error||"Could not cancel subscription.");else await load();setCancelling(false)}
 return <main className="page"><div className="section-head"><div><div className="eyebrow">CA Workspace</div><h1>Billing & usage</h1><p className="muted">Recurring quota, PAYG page credits and subscription status.</p></div><div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher /><Link className="btn" href="/pricing?family=ca">Change plan</Link><Link className="btn" href="/ca/clients">Clients</Link><Link className="btn" href="/dashboard">Dashboard</Link></div></div>
 {loading?<div className="card">Loading…</div>:error?<div className="status warn">{error}</div>:usage&&<><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:14}}>
  <div className="card"><div className="muted">Plan</div><strong>{usage.plan_name||"No active plan"}</strong><p>{usage.subscription_status}</p>{subscription?.razorpay_subscription_id&&!subscription.cancel_at_period_end&&<button className="btn" disabled={cancelling} onClick={cancel}>{cancelling?"Cancelling…":"Cancel at period end"}</button>}{subscription?.cancel_at_period_end&&<p className="muted">Cancellation scheduled for the end of this period.</p>}</div>
  <div className="card"><div className="muted">Pages</div><strong>{usage.pages_used.toLocaleString()} / {usage.page_limit?.toLocaleString()||"—"}</strong><p>Current month</p></div>
  <div className="card"><div className="muted">PAYG balance</div><strong>{usage.payg_balance.toLocaleString()}</strong><p>Pages available</p></div>
  <div className="card"><div className="muted">Seats</div><strong>{usage.seats_used} / {usage.seat_limit??"—"}</strong><p>Workspace members</p></div>
  <div className="card"><div className="muted">Clients</div><strong>{usage.clients_used} / {usage.client_limit??"—"}</strong><p>Active clients</p></div>
  <div className="card"><div className="muted">Renewal</div><strong>{usage.current_period_end?new Date(usage.current_period_end).toLocaleDateString():"—"}</strong><p>{usage.cancel_at_period_end?"Cancels at period end":"Auto-renewing"}</p></div>
 </div>
 <section className="card" style={{marginTop:20}}><h2>PAYG activity</h2>{ledger.length===0?<p className="muted">No PAYG purchases or consumption yet.</p>:<div className="table-wrap"><table><thead><tr><th>Date</th><th>Change</th><th>Reason</th><th>Expires</th></tr></thead><tbody>{ledger.map(x=><tr key={x.id}><td>{new Date(x.created_at).toLocaleString()}</td><td>{x.pages_delta>0?"+":""}{x.pages_delta.toLocaleString()}</td><td>{x.reason}</td><td>{x.expires_at?new Date(x.expires_at).toLocaleDateString():"—"}</td></tr>)}</tbody></table></div>}</section></>}
 </main>
}
