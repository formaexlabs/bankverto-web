"use client";
import {useState} from "react";
import {useSearchParams} from "next/navigation";
import Script from "next/script";
declare global { interface Window { Razorpay?: new (options:Record<string,unknown>)=>{open:()=>void}; } }
type Plan={code:string;name:string;family:string;billing_interval:string;amount_inr_paise:number|null;page_limit:number|null;upload_limit:number|null;seat_limit:number|null;client_limit:number|null;features:string[];badge:string|null};
type Pack={code:string;name:string;pages:number;amount_inr_paise:number};
const personalBase=["PDF, CSV, JPG & PNG","Password-protected PDF support","Global bank & currency support","OCR, extraction & cleaning","Merchant naming & categorization","UPI/payment rail intelligence","Transfer, refund, fee, recurring, subscription & duplicate detection","Dashboard, analytics & budgets","CSV/XLSX exports"];
const plus=["Advanced analytics & budgeting","Multiple accounts","Subscription calendar & price-change detection","Annualized spending","Historical comparisons","Advanced Money Assistant","Priority processing"];
const pro=["Advanced cash-flow analysis","Advanced financial rules & reports","Scheduled exports","Full JSON exports","API capabilities","Long-range Money Assistant","Higher processing priority"];
export default function PricingCheckout({plans,packs}:{plans:Plan[];packs:Pack[]}){
 const searchParams=useSearchParams();
 const [family,setFamily]=useState(()=>searchParams.get("family")==="ca"?"ca":"personal"),[annual,setAnnual]=useState(()=>searchParams.get("interval")==="yearly"),[busy,setBusy]=useState(""),[error,setError]=useState(""),[paygIdempotencyKeys,setPaygIdempotencyKeys]=useState<Record<string,string>>({});
 const visible=plans.filter(p=>p.family===family&&p.billing_interval===(annual?"yearly":"monthly")&&p.name!=="Enterprise");
 async function verifyAndRedirect(body:Record<string,string>){
  const r=await fetch("/api/billing/verify-checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok){setError(d.error||"Payment verification failed.");setBusy("");return false}
  location.href="/billing?payment=success";return true;
 }
 async function subscribe(code:string){
  setBusy(code);setError("");
  const r=await fetch("/api/billing/create-subscription",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({planCode:code})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok){setError(d.error||"Could not start checkout");setBusy("");return}
  if(!window.Razorpay){setError("Payment checkout is still loading. Please retry.");setBusy("");return}
  new window.Razorpay({
   key:d.keyId,subscription_id:d.subscriptionId,name:"Bankverto",description:d.plan.name+" subscription",
   handler:(response:any)=>verifyAndRedirect({
    kind:"subscription",subscriptionId:response.razorpay_subscription_id,paymentId:response.razorpay_payment_id,signature:response.razorpay_signature
   })
  }).open();setBusy("");
 }
 async function buyPack(code:string){
  setBusy(code);setError("");
  const idempotencyKey=paygIdempotencyKeys[code]||crypto.randomUUID();
  if(!paygIdempotencyKeys[code])setPaygIdempotencyKeys(prev=>({...prev,[code]:idempotencyKey}));
  const r=await fetch("/api/billing/create-payg-order"+(location.search||""),{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":idempotencyKey},body:JSON.stringify({packCode:code})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok){setError(d.error||"Could not start checkout");setBusy("");return}
  if(!window.Razorpay){setError("Payment checkout is still loading. Please retry.");setBusy("");return}
  new window.Razorpay({
   key:d.keyId,amount:d.pack.amountPaise,currency:"INR",order_id:d.orderId,name:"Bankverto",description:d.pack.name+" processing pack",
   handler:(response:any)=>verifyAndRedirect({
    kind:"order",orderId:response.razorpay_order_id,paymentId:response.razorpay_payment_id,signature:response.razorpay_signature
   })
  }).open();setBusy("");
 }
 return <div style={{marginTop:32}}><Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive"/><div className="filters" style={{justifyContent:"space-between"}}><div><button className={family==="personal"?"btn primary":"btn"} onClick={()=>setFamily("personal")}>Personal Finance</button><button className={family==="ca"?"btn primary":"btn"} onClick={()=>setFamily("ca")}>CA Workspace</button></div><div><button className={!annual?"btn primary":"btn"} onClick={()=>setAnnual(false)}>Monthly</button><button className={annual?"btn primary":"btn"} onClick={()=>setAnnual(true)}>Annual</button></div></div>{error&&<div className="status warn" style={{margin:"16px 0"}}>{error}</div>}<div className="grid grid3" style={{marginTop:20}}>{visible.map(p=><div className="card" key={p.code} style={{position:"relative"}}>{p.badge&&<span className="status ok" style={{position:"absolute",right:16,top:16}}>{p.badge}</span>}<div className="eyebrow">{p.name}</div><h2 style={{fontSize:36}}>₹{Math.round((p.amount_inr_paise||0)/100).toLocaleString("en-IN")}<span className="muted" style={{fontSize:14}}>/{annual?"year":"month"}</span></h2><p className="muted">{family==="personal"?((p.upload_limit??"∞").toLocaleString?.("en-IN")||p.upload_limit)+" uploads · "+((p.page_limit??0).toLocaleString("en-IN"))+" pages/month":(p.page_limit==null?"Custom":p.page_limit.toLocaleString("en-IN")+" pages")+" · "+(p.seat_limit==null?"Custom":p.seat_limit+" seats")+" · "+(p.client_limit==null?"Unlimited":p.client_limit+" clients")}</p>{p.code==="personal_free"?<a className="btn primary" href="/upload">Start free</a>:<button className="btn primary" disabled={busy===p.code} onClick={()=>subscribe(p.code)}>{busy===p.code?"Opening…":"Subscribe"}</button>}<ul className="muted" style={{lineHeight:1.8,paddingLeft:20}}>{(family==="personal"?(p.name==="Free"?personalBase:p.name==="Plus"?personalBase.concat(plus):personalBase.concat(plus,pro)):(p.features||[])).map((f,i)=><li key={i}>{f}</li>)}</ul></div>)}</div>{family==="ca"&&<section className="card" style={{marginTop:24}}><div className="eyebrow">CA Pay-As-You-Go</div><h2>Additional processing pages</h2><p className="muted">Separate from recurring CA subscription quotas.</p><div className="grid grid3">{packs.map(p=><div key={p.code} className="card"><strong>{p.name}</strong><p className="muted">{p.pages.toLocaleString("en-IN")} processing pages</p><div className="metric">₹{Math.round(p.amount_inr_paise/100).toLocaleString("en-IN")}</div><button className="btn primary" disabled={busy===p.code} onClick={()=>buyPack(p.code)}>{busy===p.code?"Opening…":"Buy pages"}</button></div>)}</div></section>}{family==="ca"&&<div className="card" style={{marginTop:24}}><div className="eyebrow">Enterprise</div><h2>Custom workspace</h2><p className="muted">Custom volume, seats, clients, processing capacity, SSO, regional processing, integrations and contractual requirements.</p><a className="btn" href="mailto:sales@bankverto.com">Contact sales</a></div>}</div>;
}