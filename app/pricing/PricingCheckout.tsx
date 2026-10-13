'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {billingDestination} from '@/lib/upgrade-routing';
declare global{interface Window{Razorpay?:new(options:Record<string,unknown>)=>{open:()=>void}}}
type Plan={code:string;name:string;family:string;billing_interval:string;amount_inr_paise:number|null;page_limit:number|null;upload_limit:number|null;seat_limit:number|null;client_limit:number|null;active:boolean;razorpay_plan_id:string|null};
type Pack={code:string;name:string;pages:number;amount_inr_paise:number;active:boolean};
const price=(n:number|null)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format((n||0)/100);

function planBullets(plan:Plan){
 const code=plan.code.replace('_annual','');
 const features:Record<string,string[]>={
  personal_free:['PDF, CSV and image statement imports','Review transactions and basic spending insights','Basic budgets, CSV and Excel downloads','Basic Money Assistant'],
  personal_plus:['Everything in Personal Free','Up to 3 personal bank, card or wallet accounts','Advanced budgets and subscription tracking','Extended analytics and Money Assistant history'],
  personal_pro:['Everything in Personal Plus','Up to 6 personal financial accounts','Cash-flow summaries and financial reports','Scheduled exports, JSON and longer-range history'],
  ca_free:['One client record and one staff seat','Transaction extraction with source review','Basic reconciliation, CSV and Excel','No Tally ledger-mapping exports on Free'],
  ca_solo:['Everything in CA Free','20 client records, 1 staff seat','Ledger mapping and Tally XML Payment/Receipt vouchers in INR','Custom category rules and practice audit trail'],
  ca_practice:['Everything in Solo','75 client records and up to 5 staff seats','Client-scoped review, invoice matching and reports','Larger team and statement-processing allowance'],
  ca_firm:['Everything in Practice','250 client records and up to 12 staff seats','Scheduled exports and practice review workflows','Higher monthly capacity for busy firms'],
  ca_enterprise:['Capacity and support agreed before purchase','Only implemented integrations included in a signed scope','No on-device or regional-hosting commitment without agreement'],
 };
 return features[code]||['Extract and review transactions','Export verified records'];
}
const planAudience:Record<string,string>={
 personal_free:'Personal essentials',personal_plus:'Everyday money management',
 personal_pro:'More history and analysis',ca_free:'Evaluate with one client',
 ca_solo:'Independent CA or bookkeeper',ca_practice:'Small practice team',
 ca_firm:'Growing CA firm',ca_enterprise:'Custom procurement',
};
async function loadCheckout(){if(window.Razorpay)return;await new Promise<void>((resolve,reject)=>{const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.onload=()=>resolve();script.onerror=()=>{script.remove();reject(Error('Payment checkout could not load. Please retry.'))};document.head.appendChild(script)});if(!window.Razorpay)throw Error('Payment checkout is unavailable.')}
export default function PricingCheckout({plans,packs,lockedFamily,lockedWorkspaceId,currentPlanCode,canPurchase=true,paymentReady=true}:{plans:Plan[];packs:Pack[];lockedFamily?:'personal'|'ca';lockedWorkspaceId?:string;currentPlanCode?:string;canPurchase?:boolean;paymentReady?:boolean}){
 const [family,setFamily]=useState(lockedFamily||'ca'),[annual,setAnnual]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),[workspace,setWorkspace]=useState(lockedWorkspaceId||''),[workspaces,setWorkspaces]=useState<{workspace_id:string;workspace_name:string;role:string;is_owner:boolean}[]>([]);
 const [keys,setKeys]=useState<Record<string,string>>({});
 const [comparePlans,setComparePlans]=useState(true);
 useEffect(()=>{const params=new URLSearchParams(location.search);setFamily(lockedFamily||(params.get('family')==='personal'?'personal':'ca'));setWorkspace(lockedWorkspaceId||params.get('workspaceId')||'');if(lockedFamily)return;fetch('/api/ca/workspaces').then(r=>r.ok?r.json():null).then(d=>{if(d)setWorkspaces((d.workspaces||[]).filter((w:any)=>w.is_owner===true))}).catch(()=>{})},[lockedFamily,lockedWorkspaceId]);
 async function checkout(code:string,pack=false){if(busy||!canPurchase||!paymentReady)return;setBusy(code);setError('');try{if(family==='ca'&&!workspace)throw Error('Select the CA workspace for this purchase.');await loadCheckout();const key=keys[code]||crypto.randomUUID();setKeys(k=>({...k,[code]:key}));const r=await fetch(pack?`/api/billing/create-payg-order?workspaceId=${encodeURIComponent(workspace)}`:'/api/billing/create-subscription',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(pack?{packCode:code}:{planCode:code,workspaceId:family==='ca'?workspace||undefined:undefined})});const d=await r.json();if(r.status===401){location.assign('/login?next='+encodeURIComponent(lockedFamily?(family==='ca'?'/ca/billing/upgrade'+(workspace?'?'+new URLSearchParams({workspaceId:workspace}):''):'/billing/upgrade'):'/pricing'));return}if(!r.ok)throw Error(d.error||'Checkout could not start.');new window.Razorpay!({key:d.keyId,name:'Bankverto',...(pack?{order_id:d.orderId,amount:d.pack.amountPaise,currency:'INR'}:{subscription_id:d.subscriptionId}),handler:async(value:any)=>{try{const verify=await fetch('/api/billing/verify-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:pack?'order':'subscription',orderId:value.razorpay_order_id,subscriptionId:value.razorpay_subscription_id,paymentId:value.razorpay_payment_id,signature:value.razorpay_signature})});if(!verify.ok)throw Error('Payment confirmation is pending. Check Billing before paying again.');location.assign(billingDestination(family==='ca'?'ca':'personal',workspace))}catch(e){setError(e instanceof Error?e.message:'Confirmation failed.')}finally{setBusy('')}},modal:{ondismiss:()=>setBusy('')}}).open()}catch(e){setError(e instanceof Error?e.message:'Checkout could not start.');setBusy('')}}
 const visible=plans.filter(p=>p.family===family&&(p.billing_interval==='custom'||p.amount_inr_paise===0||p.billing_interval===(annual?'yearly':'monthly')));
 const paidVisible=visible.filter(p=>p.amount_inr_paise!==0);
 const displayed=comparePlans?visible:visible.filter(p=>p.amount_inr_paise===0);
 return <section className="plan-comparison">
  <p className="pricing-purchase-notice">
   {family==='personal'
    ?'Personal plans organise your own financial accounts, not client books. Professional client processing needs a CA workspace.'
    :'CA plans are for authorized client statements, reconciliation, ledger mapping and accounting exports.'}
   {' '}<Link href="/terms">Plan terms</Link> · <Link href="/privacy">Privacy</Link> · <Link href="/refunds">Refunds & cancellation</Link>.
  </p>
  <div className="pricing-switches">
   {!lockedFamily&&<div role="group" aria-label="Product">
    {(['ca','personal'] as const).map(f=><button key={f}
     type="button" className={`btn ${family===f?'primary':''}`}
     aria-pressed={family===f} onClick={()=>setFamily(f)}>
     {f==='ca'?'CA Workspace':'Personal Finance'}
    </button>)}
   </div>}
   <div role="group" aria-label="Billing interval">
    <button type="button" className={`btn ${!annual?'primary':''}`} aria-pressed={!annual} onClick={()=>setAnnual(false)}>Monthly</button>
    <button type="button" className={`btn ${annual?'primary':''}`} aria-pressed={annual} onClick={()=>setAnnual(true)}>Annual · 2 months free</button>
   </div>
  </div>
  {family==='ca'&&!lockedWorkspaceId&&comparePlans&&paymentReady&&<label className="client-pick">
   Workspace for billing
   <select value={workspace} onChange={e=>setWorkspace(e.target.value)}>
    <option value="">Choose a workspace you own</option>
    {workspaces.map(w=><option key={w.workspace_id} value={w.workspace_id}>{w.workspace_name}</option>)}
   </select>
   <Link href="/workspaces/new">Create a practice workspace</Link>
  </label>}
  {error&&<p role="alert" className="status warn">{error}</p>}
  {!paymentReady&&<aside className="plan-availability" role="status">
   <strong>Free plans are available. Paid checkout has not opened.</strong>
   <p>Compare the proposed monthly or annual prices below. No payment will be taken until checkout is enabled; existing records remain available.</p>
  </aside>}
  <div className={`pricing-grid pricing-grid-${family}`}>
   {displayed.map(p=>{
    const code=p.code.replace('_annual','');
    const isCurrent=currentPlanCode?.replace('_annual','')===code;
    const purchasable=paymentReady&&canPurchase&&p.active&&Boolean(p.razorpay_plan_id);
    return <article className={`card plan-card ${code==='ca_solo'||code==='personal_plus'?'highlight':''}`} key={p.code}>
     <div className="plan-heading">
      <h2 className="plan-name">{p.name}</h2>
      <span className="plan-status">{p.amount_inr_paise===0?'Available now':p.billing_interval==='custom'?'By agreement':purchasable?'Available':'Preview pricing'}</span>
     </div>
     <p className="plan-audience">{planAudience[code]||'Statement processing'}</p>
     {isCurrent&&<span className="current-plan">Current plan</span>}
     <p className="plan-price">{p.billing_interval==='custom'?'Contact us':p.amount_inr_paise===0?'Free':price(p.amount_inr_paise)}
      <small>{p.amount_inr_paise?annual&&p.billing_interval!=='custom'?'/year':p.billing_interval==='custom'?'':'/month':''}</small>
     </p>
     <p className="muted">{p.upload_limit===null?'Custom upload capacity':`${p.upload_limit} uploads/month`}
      {' · '}{p.page_limit===null?'Custom pages':`${p.page_limit.toLocaleString('en-IN')} pages/month`}</p>
     {family==='ca'&&<p className="plan-client-capacity">
      {p.client_limit===null?'Clients by agreement':`${p.client_limit} ${p.client_limit===1?'client':'clients'}`}
      {' · '}{p.seat_limit===null?'Staff seats by agreement':`${p.seat_limit} staff ${p.seat_limit===1?'seat':'seats'}`}
     </p>}
     <ul>{planBullets(p).map(item=><li key={item}>{item}</li>)}</ul>
     {p.billing_interval==='custom'
      ?<Link className="btn primary" href={lockedFamily==='ca'?'/ca/support?'+new URLSearchParams({workspaceId:workspace}):'/support'}>Discuss requirements</Link>
      :p.amount_inr_paise===0
       ?<Link className="btn primary" href={lockedFamily?billingDestination(family==='ca'?'ca':'personal',workspace):'/signup'}>{isCurrent?'Open workspace':'Start free'}</Link>
       :isCurrent
        ?<Link className="btn primary" href={billingDestination(family==='ca'?'ca':'personal',workspace)}>Manage plan</Link>
        :!purchasable
         ?<p className="plan-coming-soon">Subscriptions opening after payment setup</p>
         :<button className="btn primary" disabled={!!busy} onClick={()=>checkout(p.code)}>
          {busy===p.code?'Opening checkout…':'Choose plan'}
         </button>}
    </article>;
   })}
  </div>
  {paidVisible.length>0&&<button type="button" className="btn pricing-compare-toggle" aria-expanded={comparePlans}
   onClick={()=>setComparePlans(value=>!value)}>{comparePlans?'Show free only':`Compare all ${paidVisible.length+1} plans`}</button>}
  {family==='ca'&&comparePlans&&packs.length>0&&paymentReady&&<section className="card" style={{marginTop:24}}>
   <h2>Extra processing pages</h2>
   <p className="muted">Available for an active paid CA workspace. Credits are workspace-specific and subject to the posted expiry terms.</p>
   <div className="pricing-grid">{packs.map(p=><article key={p.code}>
    <h3>{p.name}</h3><p>{p.pages.toLocaleString('en-IN')} pages · {price(p.amount_inr_paise)}</p>
    <button className="btn" disabled={!!busy||!canPurchase||!p.active} onClick={()=>checkout(p.code,true)}>
     {busy===p.code?'Opening checkout…':'Buy pages'}
    </button>
   </article>)}</div>
  </section>}
  <p className="muted plan-terms-footnote">Processing limits reset each UTC month, including on annual plans. Unused monthly pages do not roll over.
   Client records are distinct from personal bank accounts. Only upload client data with the necessary authority.
   Reviewed records and export compatibility must be checked against original statements and your accounting system.</p>
 </section>;
}
