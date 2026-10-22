'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {formatMinor,priceFor,type CurrencyCatalog} from '@/lib/currencies';
import {billingDestination} from '@/lib/upgrade-routing';
import {CheckoutDismissed,loadRazorpayCheckout,openRazorpayCheckout} from '@/lib/razorpay-checkout';
type Plan={code:string;name:string;family:string;billing_interval:string;amount_inr_paise:number|null;page_limit:number|null;upload_limit:number|null;seat_limit:number|null;client_limit:number|null;active:boolean;razorpay_plan_id:string|null};
type Pack={code:string;name:string;pages:number;amount_inr_paise:number;active:boolean};

function planBullets(plan:Plan){
 const code=plan.code.replace('_annual','');
 const features:Record<string,string[]>={
  personal_free:['PDF, CSV and image statement imports, including password-protected PDFs','One personal financial account','Transaction review, basic spending insights and 3 active budgets','CSV and Excel downloads','Money Assistant: up to 90 days per question'],
  personal_plus:['Everything in Personal Free','Up to 3 personal bank, card or wallet accounts','Advanced budgets and subscription tracking','Extended analytics and Money Assistant: up to 2 years per question'],
  personal_pro:['Everything in Personal Plus','Up to 6 personal financial accounts','Cash-flow summaries and financial reports','Scheduled exports, JSON and Money Assistant: up to 10 years per question'],
  ca_free:['One client record','PDF, CSV and image imports with transaction and narration review','Basic reconciliation, CSV and Excel','Manual invoice register and exact one-to-one matching','No Tally ledger-mapping exports on Free'],
  ca_solo:['Everything in CA Free','20 client records','Ledger mapping and Tally XML Payment/Receipt vouchers in INR','Custom category rules and practice audit trail'],
  ca_practice:['Everything in Solo','75 client records','Client-scoped review, invoice matching and reports','Larger statement-processing allowance'],
  ca_firm:['Everything in Practice','250 client records','Scheduled exports and practice review workflows','Higher monthly capacity for busy firms'],
 };
 return features[code]||['Extract and review transactions','Export verified records'];
}
const planAudience:Record<string,string>={
 personal_free:'Personal essentials',personal_plus:'Everyday money management',
 personal_pro:'More history and analysis',ca_free:'Evaluate with one client',
 ca_solo:'Independent CA or bookkeeper',ca_practice:'Growing practice',
 ca_firm:'Growing CA firm',
};
export default function PricingCheckout({plans,packs,lockedFamily,lockedWorkspaceId,currentPlanCode,canPurchase=true,paymentReady=true}:{plans:Plan[];packs:Pack[];lockedFamily?:'personal'|'ca';lockedWorkspaceId?:string;currentPlanCode?:string;canPurchase?:boolean;paymentReady?:boolean}){
 const [family,setFamily]=useState(lockedFamily||'personal'),[annual,setAnnual]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),[workspace,setWorkspace]=useState(lockedWorkspaceId||''),[workspaces,setWorkspaces]=useState<{workspace_id:string;workspace_name:string;role:string;is_owner:boolean}[]>([]);
 const [currency,setCurrency]=useState('INR');
 const [currencyCatalog,setCurrencyCatalog]=useState<CurrencyCatalog|null>(null);
 const [suggestion,setSuggestion]=useState<string|null>(null);
 const [currenciesReady,setCurrenciesReady]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/billing/currencies',{signal:controller.signal,cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
   if(!data)return;
   const catalog=data.catalog as CurrencyCatalog;
   const available=new Set(['INR',...Object.values({...catalog.plans,...catalog.packs}).flatMap(prices=>Object.keys(prices))]);
   setCurrencyCatalog(catalog);setSuggestion(data.suggestedCurrency||null);
   let saved:string|null=null;try{saved=localStorage.getItem('bankverto.billing-currency.v1')}catch{}
   setCurrency(saved&&available.has(saved)?saved:available.has(data.suggestedCurrency)?data.suggestedCurrency:'INR');
  }).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setCurrenciesReady(true)});
  return ()=>controller.abort();
 },[]);
 function chooseCurrency(value:string){setCurrency(value);try{localStorage.setItem('bankverto.billing-currency.v1',value)}catch{}}
 const keys=useRef<Record<string,string>>({});
 const checkoutInFlight=useRef(false);
 const [comparePlans,setComparePlans]=useState(true);
 useEffect(()=>{const params=new URLSearchParams(location.search);setFamily(lockedFamily||(params.get('family')==='ca'?'ca':'personal'));setWorkspace(lockedWorkspaceId||params.get('workspaceId')||'');if(lockedFamily)return;fetch('/api/ca/workspaces').then(r=>r.ok?r.json():null).then(d=>{if(d)setWorkspaces((d.workspaces||[]).filter((w:any)=>w.is_owner===true))}).catch(()=>{})},[lockedFamily,lockedWorkspaceId]);
 async function checkout(code:string,pack=false){
  if(checkoutInFlight.current||!canPurchase||!paymentReady||!currenciesReady)return;
  checkoutInFlight.current=true;
  setBusy(code);setError('');
  // Keep the purchase attached to the context in which it started.
  const checkoutFamily=family,checkoutWorkspace=workspace,checkoutCurrency=currency;
  try{
   if(checkoutFamily==='ca'&&!checkoutWorkspace){location.assign('/ca/billing/upgrade');return;}
   const product=pack?packs.find(p=>p.code===code):plans.find(p=>p.code===code);
   const expected=product?priceFor(currencyCatalog,pack?'packs':'plans',code,checkoutCurrency,product.amount_inr_paise):null;
   if(!expected)throw Error('This product is not available in the selected currency.');
   await loadRazorpayCheckout();
   const scope=`${checkoutFamily}:${checkoutWorkspace}:${pack?'pack':'plan'}:${code}:${checkoutCurrency}`;
   const key=keys.current[scope]||(keys.current[scope]=crypto.randomUUID());
   const r=await fetch(pack?`/api/billing/create-payg-order?workspaceId=${encodeURIComponent(checkoutWorkspace)}`:'/api/billing/create-subscription',{
    method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},
    body:JSON.stringify(pack?{packCode:code,currency:checkoutCurrency,expectedAmountMinor:expected.amount_minor}:{planCode:code,currency:checkoutCurrency,expectedAmountMinor:expected.amount_minor,workspaceId:checkoutFamily==='ca'?checkoutWorkspace||undefined:undefined}),
    signal:AbortSignal.timeout(60000),
   });
   const d=await r.json();
   if(r.status===401){
    location.assign('/login?next='+encodeURIComponent(checkoutFamily==='ca'?'/ca/billing/upgrade'+(checkoutWorkspace?'?'+new URLSearchParams({workspaceId:checkoutWorkspace}):''):'/billing/upgrade'));
    return;
   }
   if(!r.ok)throw Error(d.error||'Checkout could not start.');
   if(typeof d.keyId!=='string'||!(pack?d.orderId:d.subscriptionId)||(!pack&&d.billingPrice?.currency!==checkoutCurrency)
     ||(pack&&(!Number.isSafeInteger(d.pack?.amountPaise)||d.pack.amountPaise<(checkoutCurrency==='INR'?100:1)||d.pack.currency!==checkoutCurrency))){
    throw Error('Checkout response was incomplete. Please retry.');
   }
   const result=await openRazorpayCheckout({
    key:d.keyId,name:'Bankverto',
    ...(pack?{order_id:d.orderId,amount:d.pack.amountPaise,currency:d.pack.currency}:{subscription_id:d.subscriptionId}),
   });
   try{
    const verify=await fetch('/api/billing/verify-checkout',{
     method:'POST',headers:{'Content-Type':'application/json'},
     // Verify against the original server-created identifiers, not callback IDs.
     body:JSON.stringify({kind:pack?'order':'subscription',
      orderId:pack?d.orderId:undefined,subscriptionId:pack?undefined:d.subscriptionId,
      paymentId:result.razorpay_payment_id,signature:result.razorpay_signature}),
     signal:AbortSignal.timeout(30000),
    });
    if(!verify.ok)throw Error('verification_pending');
   }catch{
    throw Error('Payment confirmation is pending. Check Billing before paying again.');
   }
   location.assign(billingDestination(checkoutFamily==='ca'?'ca':'personal',checkoutWorkspace));
  }catch(e){
   if(!(e instanceof CheckoutDismissed))setError(e instanceof Error?e.message:'Checkout could not start.');
  }finally{
   checkoutInFlight.current=false;setBusy('');
  }
 }
 const currencyOptions=[...new Set(['INR',...Object.values({...currencyCatalog?.plans,...currencyCatalog?.packs}).flatMap(prices=>Object.keys(prices))])].sort();
 const visible=plans.filter(p=>(p.active||p.code===currentPlanCode)&&p.family===family&&p.code!=='ca_enterprise'&&p.billing_interval!=='custom'&&(p.amount_inr_paise===0||p.billing_interval===(annual?'yearly':'monthly')));
 const paidVisible=visible.filter(p=>p.amount_inr_paise!==0);
 const displayed=comparePlans?visible:visible.filter(p=>p.amount_inr_paise===0);
 return <section className="plan-comparison">
  <p className="pricing-purchase-notice">
   {family==='personal'
    ?'Personal plans organise your own financial accounts. Professional client processing needs a CA workspace.'
    :'CA plans cover client statements, reconciliation, ledger mapping and accounting exports. Client records are distinct from personal bank accounts.'}
  </p>
  <div className="pricing-switches">
   {!lockedFamily&&<div role="group" aria-label="Product">
    {(['personal','ca'] as const).map(f=><button key={f}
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
  <label className="client-pick">
   Billing currency
   <select value={currency} disabled={!!busy||!currenciesReady} onChange={event=>chooseCurrency(event.target.value)}>
    {currencyOptions.map(code=><option key={code} value={code}>{code}</option>)}
   </select>
  </label>
  <p className="muted" role="status">{!currenciesReady?'Checking available currencies…':suggestion&&suggestion!==currency&&!currencyOptions.includes(suggestion)
   ?`Billing in ${suggestion} is not available yet. Prices and checkout are in ${currency}.`
   :`Prices and checkout are in ${currency}. You can change this above. Your statement currencies stay as printed.`}</p>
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
   <strong>Free plans are available. Paid checkout is temporarily unavailable.</strong>
   <p>Paid plan prices are shown for comparison only. Purchases are unavailable while payment setup or service availability is being checked. Your current plan and records remain available.</p>
  </aside>}
  <div className={`pricing-grid pricing-grid-${family}`}>
   {displayed.map(p=>{
    const code=p.code.replace('_annual','');
    const isCurrent=currentPlanCode?.replace('_annual','')===code;
    const localPrice=priceFor(currencyCatalog,'plans',p.code,currency,p.amount_inr_paise,p.razorpay_plan_id);
    const purchasable=currenciesReady&&paymentReady&&canPurchase&&p.active&&Boolean(localPrice)&&(currency!=='INR'||Boolean(p.razorpay_plan_id));
    return <article className={`card plan-card ${purchasable&&(code==='ca_solo'||code==='personal_plus')?'highlight':''}`} key={p.code}>
     <div className="plan-heading">
      <h2 className="plan-name">{p.name}</h2>
      {purchasable&&<span className="plan-status">Available</span>}
     </div>
     <p className="plan-audience">{planAudience[code]||'Statement processing'}</p>
     {isCurrent&&<span className="current-plan">Current plan</span>}
     <p className="plan-price">{p.amount_inr_paise===0?'Free':localPrice?formatMinor(localPrice.amount_minor,currency):`Unavailable in ${currency}`}
      <small>{p.amount_inr_paise?annual?'/year':'/month':''}</small>
     </p>
     <p className="muted">{p.upload_limit===null?'Upload limit unavailable':`${p.upload_limit} uploads/month`}
      {' · '}{p.page_limit===null?'Page limit unavailable':`${p.page_limit.toLocaleString('en-IN')} pages/month`}</p>
     {family==='ca'&&<p className="plan-client-capacity">
      {p.client_limit===null?'Client limit unavailable':`${p.client_limit} ${p.client_limit===1?'client':'clients'}`}
     </p>}
     <ul>{planBullets(p).map(item=><li key={item}>{item}</li>)}</ul>
     {p.amount_inr_paise===0
       ?<Link className="btn primary" href={lockedFamily?billingDestination(family==='ca'?'ca':'personal',workspace):family==='ca'?'/signup?next=%2Fworkspaces%2Fnew':'/signup'}>{isCurrent?'Open workspace':'Start free'}</Link>
       :isCurrent
        ?<Link className="btn primary" href={billingDestination(family==='ca'?'ca':'personal',workspace)}>Manage plan</Link>
        :purchasable
         ?<button className="btn primary" disabled={!!busy} onClick={()=>checkout(p.code)}>
          {busy===p.code?'Opening checkout…':'Choose plan'}
         </button>:null}
    </article>;
   })}
  </div>
  {paidVisible.length>0&&<button type="button" className="btn pricing-compare-toggle" aria-expanded={comparePlans}
   onClick={()=>setComparePlans(value=>!value)}>{comparePlans?'Show free only':`Compare all ${paidVisible.length+1} plans`}</button>}
  {family==='ca'&&comparePlans&&packs.length>0&&paymentReady&&<section className="card" style={{marginTop:24}}>
   <h2>Extra processing pages</h2>
   <p className="muted">Available for an active paid CA workspace. Purchased credits are workspace-specific and do not expire. They are used after the monthly page allowance; an active paid CA plan is required.</p>
   <div className="pricing-grid">{packs.filter(p=>p.active).map(p=>{const localPrice=priceFor(currencyCatalog,'packs',p.code,currency,p.amount_inr_paise);return <article key={p.code}>
    <h3>{p.name}</h3><p>{p.pages.toLocaleString('en-IN')} pages · {localPrice?formatMinor(localPrice.amount_minor,currency):`Unavailable in ${currency}`}</p>
    <button className="btn" disabled={!!busy||!canPurchase||!p.active||!currenciesReady||!localPrice} onClick={()=>checkout(p.code,true)}>
     {busy===p.code?'Opening checkout…':'Buy pages'}
    </button>
   </article>})}</div>
  </section>}
  <p className="muted plan-terms-footnote">Processing limits reset each UTC month, including on annual plans. Unused monthly pages do not roll over.
</p>
  <nav className="plan-policy-links" aria-label="Purchase policies"><Link href="/terms">Plan terms</Link><Link href="/refunds">Refunds &amp; cancellation</Link></nav>
 </section>;
}


