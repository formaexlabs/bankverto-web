"use client"
import AppNav from '../../components/AppNav';;
import {useEffect,useState} from "react";
import Link from "next/link";
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Usage={plan_code:string|null;plan_name:string|null;page_limit:number|null;pages_used:number;payg_balance:number;seat_limit:number|null;seats_used:number;client_limit:number|null;clients_used:number;subscription_status:string;current_period_end:string|null;cancel_at_period_end:boolean};
export default function CABillingPage(){
 const [usage,setUsage]=useState<Usage|null>(null); const [error,setError]=useState(""); const [loading,setLoading]=useState(true);
 useEffect(()=>{(async()=>{const r=await fetch("/api/ca/billing"+window.location.search,{cache:"no-store"});const d=await r.json().catch(()=>({}));if(r.ok)setUsage(d.usage);else setError(d.error||"Could not load CA workspace usage.");setLoading(false)})()},[]);
 return <main className="page"><AppNav /><div className="section-head"><div><div className="eyebrow">CA Workspace</div><h1>Usage</h1><p className="muted">CA Workspace is included for free. Standard upload quota applies per user.</p></div><div style={{display:"flex",gap:8,alignItems:"center"}}><CAWorkspaceSwitcher /><Link className="btn" href="/ca">CA Workspace</Link><Link className="btn" href="/dashboard">Dashboard</Link></div></div>
 {loading?<div className="card">Loading…</div>:error?<div className="status warn">{error}</div>:usage&&<><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:14}}>
  <div className="card"><div className="muted">Plan</div><strong>Free</strong><p>All CA features included</p></div>
  <div className="card"><div className="muted">Pages</div><strong>{usage.pages_used.toLocaleString()} / {usage.page_limit?.toLocaleString()||"—"}</strong><p>Current month</p></div>
  <div className="card"><div className="muted">Seats</div><strong>{usage.seats_used} / {usage.seat_limit??"Unlimited"}</strong><p>Workspace members</p></div>
  <div className="card"><div className="muted">Clients</div><strong>{usage.clients_used} / {usage.client_limit??"Unlimited"}</strong><p>Active clients</p></div>
 </div><section className="card" style={{marginTop:20}}><h2>Billing status</h2><p className="muted">No paid CA plan is required. Existing historical payment/subscription records do not change current free entitlements.</p></section></>}
 </main>
}
