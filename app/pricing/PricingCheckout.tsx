"use client";

import {useState} from "react";
import {useSearchParams} from "next/navigation";
import Script from "next/script";

declare global {
  interface Window {
    Razorpay?: new (options:Record<string,unknown>)=>{open:()=>void};
  }
}

type Plan={
  code:string;
  name:string;
  family:string;
  billing_interval:string;
  amount_inr_paise:number|null;
  page_limit:number|null;
  upload_limit:number|null;
  seat_limit:number|null;
  client_limit:number|null;
  features:string[];
  badge:string|null;
};

type Pack={code:string;name:string;pages:number;amount_inr_paise:number};

const personalBase=[
  "PDF, CSV, JPG & PNG statement processing",
  "Password-protected PDF support",
  "Global bank & currency support",
  "OCR, extraction & transaction cleaning",
  "Merchant naming & categorization",
  "UPI & payment-rail intelligence",
  "Transfer, refund, fee, recurring, subscription & duplicate detection",
  "Dashboard, analytics & budgeting",
  "CSV & XLSX exports",
];

const plus=[
  "Advanced analytics & budgeting",
  "Multiple bank accounts",
  "Subscription calendar & price-change detection",
  "Annualized spending insights",
  "Historical spending comparisons",
  "Advanced Money Assistant",
  "Priority processing",
];

const pro=[
  "Advanced cash-flow analysis",
  "Advanced financial rules & reports",
  "Scheduled exports",
  "Full JSON exports",
  "API capabilities",
  "Long-range Money Assistant",
  "Higher processing priority",
];

const caCopy:Record<string,{tagline:string;benefits:string[]}> = {
  "CA Free":{
    tagline:"Explore professional bank-data workflows before committing.",
    benefits:[
      "Core statement processing and OCR",
      "Transaction cleaning, categorization and merchant normalization",
      "Review, reconciliation and custom rules",
      "Professional CSV/XLSX export workflows",
      "Audit trail and transaction provenance",
    ],
  },
  "CA Solo":{
    tagline:"Process client statements faster as an independent CA or accountant.",
    benefits:[
      "Everything in CA Free",
      "Professional-scale processing capacity",
      "Client-ready review and reconciliation workflows",
      "Ledger mapping and accounting exports",
      "Built for recurring client work",
    ],
  },
  "CA Practice":{
    tagline:"Run your firm's bank-statement workflow from one workspace.",
    benefits:[
      "Everything in CA Solo",
      "Team and client workspace workflows",
      "Client portal and document requests",
      "Advanced review, approval and reconciliation workflows",
      "Accounting integrations and priority processing",
    ],
  },
  "CA Firm":{
    tagline:"Automate bank-data operations across a growing accounting firm.",
    benefits:[
      "Everything in CA Practice",
      "Advanced client and approval workflows",
      "Firm-wide rules and automation",
      "API and webhook capabilities",
      "High-volume processing, governance and integrations",
    ],
  },
};

function formatInr(paise:number|null){
  return "₹"+Math.round((paise||0)/100).toLocaleString("en-IN");
}

function annualSavings(monthly:number|null,annual:number|null){
  if(!monthly||!annual) return null;
  const yearlyMonthly=monthly*12;
  if(yearlyMonthly<=annual) return null;
  return Math.round(((yearlyMonthly-annual)/yearlyMonthly)*100);
}

export default function PricingCheckout({plans,packs}:{plans:Plan[];packs:Pack[]}){
  const searchParams=useSearchParams();
  const [family,setFamily]=useState(()=>searchParams.get("family")==="ca"?"ca":"personal");
  const [annual,setAnnual]=useState(()=>searchParams.get("interval")==="yearly");
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [paygIdempotencyKeys,setPaygIdempotencyKeys]=useState<Record<string,string>>({});

  const visible=plans.filter(
    p=>p.family===family &&
      p.billing_interval===(annual?"yearly":"monthly") &&
      p.name!=="Enterprise"
  );

  const monthlyPlans=plans.filter(p=>p.family===family&&p.billing_interval==="monthly");
  const monthlyByBase=new Map(monthlyPlans.map(p=>[p.code,p]));

  async function verifyAndRedirect(body:Record<string,string>){
    const r=await fetch("/api/billing/verify-checkout",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body),
    });
    const d=await r.json().catch(()=>({}));
    if(!r.ok){
      setError(d.error||"Payment verification failed.");
      setBusy("");
      return false;
    }
    location.href="/billing?payment=success";
    return true;
  }

  async function subscribe(code:string){
    setBusy(code);
    setError("");
    const r=await fetch("/api/billing/create-subscription",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({planCode:code}),
    });
    const d=await r.json().catch(()=>({}));
    if(!r.ok){
      setError(d.error||"Could not start checkout.");
      setBusy("");
      return;
    }
    if(!window.Razorpay){
      setError("Payment checkout is still loading. Please retry.");
      setBusy("");
      return;
    }
    new window.Razorpay({
      key:d.keyId,
      subscription_id:d.subscriptionId,
      name:"Bankverto",
      description:d.plan.name+" subscription",
      handler:(response:any)=>verifyAndRedirect({
        kind:"subscription",
        subscriptionId:response.razorpay_subscription_id,
        paymentId:response.razorpay_payment_id,
        signature:response.razorpay_signature,
      }),
    }).open();
    setBusy("");
  }

  async function buyPack(code:string){
    setBusy(code);
    setError("");
    const idempotencyKey=paygIdempotencyKeys[code]||crypto.randomUUID();
    if(!paygIdempotencyKeys[code]){
      setPaygIdempotencyKeys(prev=>({...prev,[code]:idempotencyKey}));
    }
    const r=await fetch("/api/billing/create-payg-order"+(location.search||""),{
      method:"POST",
      headers:{
        "Content-Type":"application/json",
        "Idempotency-Key":idempotencyKey,
      },
      body:JSON.stringify({packCode:code}),
    });
    const d=await r.json().catch(()=>({}));
    if(!r.ok){
      setError(d.error||"Could not start checkout.");
      setBusy("");
      return;
    }
    if(!window.Razorpay){
      setError("Payment checkout is still loading. Please retry.");
      setBusy("");
      return;
    }
    new window.Razorpay({
      key:d.keyId,
      amount:d.pack.amountPaise,
      currency:"INR",
      order_id:d.orderId,
      name:"Bankverto",
      description:d.pack.name+" processing pack",
      handler:(response:any)=>verifyAndRedirect({
        kind:"order",
        orderId:response.razorpay_order_id,
        paymentId:response.razorpay_payment_id,
        signature:response.razorpay_signature,
      }),
    }).open();
    setBusy("");
  }

  return (
    <div style={{marginTop:32}}>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive"/>

      <div className="filters" style={{justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <button className={family==="personal"?"btn primary":"btn"} onClick={()=>setFamily("personal")}>Personal Finance</button>
          <button className={family==="ca"?"btn primary":"btn"} onClick={()=>setFamily("ca")}>CA Workspace</button>
        </div>
        <div>
          <button className={!annual?"btn primary":"btn"} onClick={()=>setAnnual(false)}>Monthly</button>
          <button className={annual?"btn primary":"btn"} onClick={()=>setAnnual(true)}>Annual <span className="muted">save more</span></button>
        </div>
      </div>

      {error&&<div className="status warn" style={{margin:"16px 0"}}>{error}</div>}

      <div className="grid grid3" style={{marginTop:20}}>
        {visible.map(p=>{
          const isFree=p.code.endsWith("_free");
          const personalName=p.name.replace(/ Annual$/,"");
          const savings=annual&&!isFree
            ? annualSavings(
                monthlyByBase.get(p.code.replace(/_annual$/,""))?.amount_inr_paise??null,
                p.amount_inr_paise
              )
            : null;
          const copy=family==="ca"?caCopy[personalName]:null;

          return (
            <div className="card" key={p.code} style={{position:"relative",display:"flex",flexDirection:"column"}}>
              {p.badge&&<span className="status ok" style={{position:"absolute",right:16,top:16}}>{p.badge}</span>}

              <div className="eyebrow">{personalName}</div>
              <h2 style={{fontSize:36,marginBottom:4}}>
                {isFree?"Free":formatInr(p.amount_inr_paise)}
                {!isFree&&<span className="muted" style={{fontSize:14,fontWeight:400}}>/{annual?"year":"month"}</span>}
              </h2>

              {savings!==null&&<div className="status ok" style={{display:"inline-block",alignSelf:"flex-start",marginBottom:10}}>Save {savings}% annually</div>}

              {family==="personal" ? (
                <p className="muted">
                  {p.upload_limit===null?"Unlimited":p.upload_limit.toLocaleString("en-IN")} uploads/month
                  {" · "}
                  {p.page_limit===null?"Unlimited":p.page_limit.toLocaleString("en-IN")} pages
                </p>
              ):(
                <p className="muted">
                  {p.page_limit===null?"Custom":p.page_limit.toLocaleString("en-IN")+" pages"}
                  {" · "}
                  {p.seat_limit===null?"Custom":p.seat_limit+" seats"}
                  {" · "}
                  {p.client_limit===null?"Unlimited":p.client_limit+" clients"}
                </p>
              )}

              <p style={{minHeight:48,fontWeight:600}}>
                {family==="personal"
                  ? personalName==="Free"
                    ? "Convert and understand your statements at no cost."
                    : personalName==="Plus"
                      ? "More insight and control for everyday money management."
                      : "Deep financial intelligence for power users."
                  : copy?.tagline||"Professional bank-statement processing for accounting workflows."}
              </p>

              {isFree
                ? <a className="btn primary" href="/upload">Start free</a>
                : <button className="btn primary" disabled={busy===p.code} onClick={()=>subscribe(p.code)}>
                    {busy===p.code?"Opening…":annual?"Choose annual plan":"Subscribe"}
                  </button>
              }

              <ul className="muted" style={{lineHeight:1.75,paddingLeft:20,marginTop:18}}>
                {(family==="personal"
                  ? personalName==="Free"?personalBase:personalName==="Plus"?personalBase.concat(plus):personalBase.concat(plus,pro)
                  : (copy?.benefits||p.features||[])
                ).map((f,i)=><li key={i}>{f}</li>)}
              </ul>
            </div>
          );
        })}
      </div>

      {family==="ca"&&(
        <section className="card" style={{marginTop:24}}>
          <div className="eyebrow">CA Pay-As-You-Go</div>
          <h2>Extra processing when you need it</h2>
          <p className="muted">Buy additional processing pages without changing your recurring plan. Useful for occasional client spikes or unusually large workloads.</p>
          <div className="grid grid3">
            {packs.map(p=>(
              <div key={p.code} className="card">
                <strong>{p.name}</strong>
                <p className="muted">{p.pages.toLocaleString("en-IN")} processing pages</p>
                <div className="metric">{formatInr(p.amount_inr_paise)}</div>
                <button className="btn primary" disabled={busy===p.code} onClick={()=>buyPack(p.code)}>
                  {busy===p.code?"Opening…":"Buy pages"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {family==="ca"&&(
        <div className="card" style={{marginTop:24}}>
          <div className="eyebrow">Enterprise</div>
          <h2>Custom workspace</h2>
          <p className="muted">Custom volume, seats, clients, processing capacity, SSO, regional processing, integrations and contractual requirements.</p>
          <a className="btn" href="mailto:sales@bankverto.com">Contact sales</a>
        </div>
      )}

      <div className="card" style={{marginTop:24}}>
        <div className="eyebrow">Why Bankverto</div>
        <h2>From raw statements to usable financial data.</h2>
        <p className="muted" style={{maxWidth:760}}>
          Bankverto combines OCR, transaction extraction, intelligent categorization, merchant normalization,
          financial analytics and professional exports in one workflow. Upgrade when your workload or reporting needs grow.
        </p>
      </div>
    </div>
  );
}
