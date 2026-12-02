'use client';
import {useSearchParams,useRouter} from 'next/navigation';
import {Check} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {motion} from 'motion/react';
import {TACTILE_SPRING} from '@/lib/motion';
import {automaticBillingCurrency,formatMinor,priceFor,type CurrencyCatalog} from '@/lib/currencies';
import {billingDestination} from '@/lib/upgrade-routing';
import {CheckoutDismissed,loadRazorpayCheckout,openRazorpayCheckout} from '@/lib/razorpay-checkout';
type Plan={code:string;name:string;family:string;billing_interval:string;amount_inr_paise:number|null;page_limit:number|null;upload_limit:number|null;seat_limit:number|null;client_limit:number|null;active:boolean;razorpay_plan_id:string|null};
type Pack={code:string;name:string;pages:number;amount_inr_paise:number;active:boolean};

function planBullets(plan:Plan){
 const code=plan.code.replace('_annual','');
 const features:Record<string,string[]>={
  personal_free:['PDF, CSV and image statement imports, including password-protected PDFs','One personal financial account','Transaction review and basic spending insights','CSV and Excel downloads','Money Assistant: up to 90 days per question'],
  personal_plus:['Everything in Personal Free','Up to 3 personal bank, card or wallet accounts','Subscription tracking','Extended analytics and Money Assistant: up to 2 years per question'],
  personal_pro:['Everything in Personal Plus','Up to 6 personal financial accounts','Cash-flow summaries and financial reports','Scheduled exports, JSON and Money Assistant: up to 10 years per question'],
  ca_free:['One client record','PDF, CSV and image imports with transaction and narration review','Basic reconciliation, CSV and Excel','Manual invoice register and exact one-to-one matching','No Tally ledger-mapping exports on Free'],
  ca_solo:['Everything in CA Free','20 client records','Ledger mapping and Tally XML Payment/Receipt vouchers in INR','Custom category rules and practice audit trail'],
  ca_practice:['Everything in Solo','75 client records','Client-scoped review, invoice matching and reports','Larger statement-processing allowance'],
  ca_firm:['Everything in Practice','250 client records','Scheduled exports and practice review workflows','Higher monthly capacity for busy firms'],
 };
 return features[code]||['Extract and review transactions','Export verified records'];
}
/* Public comparisons are intentionally scannable; signed-in workspaces keep
 * the full feature detail shown by planBullets. All capabilities are catalog-backed. */
function publicHighlights(plan:Plan){
 const highlights:Record<string,string[]>={
  personal_free:['PDF, CSV & image imports','Transaction review & spending insights','CSV & Excel exports'],
  personal_plus:['Everything in Personal Free','Subscription tracking','Analytics & Money Assistant (2 years/question)'],
  personal_pro:['Everything in Personal Plus','Cash-flow & financial reports','Scheduled exports, JSON & Money Assistant (10 years/question)'],
  ca_free:['PDF, CSV & image imports','Transaction review & reconciliation','CSV & Excel exports; no Tally ledger mapping'],
  ca_solo:['Everything in CA Free','Ledger mapping & Tally XML INR vouchers','Category rules & practice audit trail'],
  ca_practice:['Everything in CA Solo','Client review, invoice matching & reports','Higher monthly processing capacity'],
  ca_firm:['Everything in CA Practice','Scheduled exports & practice reviews','Higher monthly processing capacity'],
 };
 return highlights[plan.code.replace('_annual','')]||planBullets(plan).slice(0,3);
}
const planAudience:Record<string,string>={
 personal_free:'Personal essentials',personal_plus:'Everyday money management',
 personal_pro:'More history and analysis',ca_free:'Evaluate with one client',
 ca_solo:'Independent CA or bookkeeper',ca_practice:'Growing practice',
 ca_firm:'Growing CA firm',
};
export default function PricingCheckout({plans,packs,lockedFamily,lockedWorkspaceId,currentPlanCode,canPurchase=true,paymentReady=true}:{plans:Plan[];packs:Pack[];lockedFamily?:'personal'|'ca';lockedWorkspaceId?:string;currentPlanCode?:string;canPurchase?:boolean;paymentReady?:boolean}){
 const router=useRouter();
 const search=useSearchParams();
 const [family,setFamily]=useState(lockedFamily||(search.get('family')==='ca'?'ca':'personal')),[annual,setAnnual]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),[workspace,setWorkspace]=useState(lockedWorkspaceId||search.get('workspaceId')||''),[workspaces,setWorkspaces]=useState<{workspace_id:string;workspace_name:string;role:string;is_owner:boolean}[]>([]);
 const billingScope=JSON.stringify([lockedFamily,lockedWorkspaceId,search.toString()]);
 const [renderedBillingScope,setRenderedBillingScope]=useState(billingScope);
 if(renderedBillingScope!==billingScope){setRenderedBillingScope(billingScope);setFamily(lockedFamily||(search.get('family')==='ca'?'ca':'personal'));setWorkspace(lockedWorkspaceId||search.get('workspaceId')||'');setError('');}
 const [currency,setCurrency]=useState('INR');
 const [currencyCatalog,setCurrencyCatalog]=useState<CurrencyCatalog|null>(null);
 const [suggestion,setSuggestion]=useState<string|null>(null);
 const [currenciesReady,setCurrenciesReady]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/billing/currencies',{signal:controller.signal,cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
   if(!data||controller.signal.aborted)return;
   const catalog=data.catalog as CurrencyCatalog;
   setCurrencyCatalog(catalog);setSuggestion(data.suggestedCurrency||null);
   setCurrency(automaticBillingCurrency(catalog,data.suggestedCurrency||null));
  }).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setCurrenciesReady(true)});
  return ()=>controller.abort();
 },[]);
 const keys=useRef<Record<string,string>>({});
 const checkoutInFlight=useRef(false);
 useEffect(()=>{if(lockedFamily)return;const controller=new AbortController();fetch('/api/ca/workspaces',{signal:controller.signal}).then(r=>r.ok?r.json():null).then(d=>{if(d&&!controller.signal.aborted)setWorkspaces((d.workspaces||[]).filter((w:any)=>w.is_owner===true))}).catch(()=>{});return()=>controller.abort()},[lockedFamily]);
 async function checkout(code:string,pack=false){
  if(checkoutInFlight.current||!canPurchase||!paymentReady||!currenciesReady)return;
  checkoutInFlight.current=true;
  setBusy(code);setError('');
  // Keep the purchase attached to the context in which it started.
  const checkoutFamily=family,checkoutWorkspace=workspace,checkoutCurrency=currency;
  try{
   if(checkoutFamily==='ca'&&!checkoutWorkspace){router.push('/ca/billing/upgrade');return;}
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
    router.push('/login?next='+encodeURIComponent(checkoutFamily==='ca'?'/ca/billing/upgrade'+(checkoutWorkspace?'?'+new URLSearchParams({workspaceId:checkoutWorkspace}):''):'/billing/upgrade'));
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
 const visible=plans.filter(p=>(p.active||p.code===currentPlanCode)&&p.family===family&&p.code!=='ca_enterprise'&&p.billing_interval!=='custom'&&(p.amount_inr_paise===0||p.billing_interval===(annual?'yearly':'monthly')));
 const currentPlan=plans.find(p=>p.code===currentPlanCode);
 const annualAvailable=plans.some(p=>p.family===family&&p.active&&p.billing_interval==='yearly');
 const workspaceIsPaid=lockedFamily==='ca'&&!!currentPlanCode&&currentPlanCode!=='ca_free';
 const hasPaidPlan=Boolean(currentPlanCode&&currentPlanCode!==(family==='ca'?'ca_free':'personal_free'));
 return <section className="plan-comparison pricing-system" data-pricing-family={family} data-pricing-context={lockedFamily?'workspace':'public'} aria-label="Compare workspace plans">
  {!lockedFamily&&<div className="pricing-public-toolbar">
   <div className="pricing-public-field">
    <span className="pricing-public-label">Workspace</span>
    <div className="pricing-family-options" data-family={family} role="group" aria-label="Workspace type">
     <button type="button" className={`pricing-family-option ${family==='personal'?'selected':''}`} aria-pressed={family==='personal'} onClick={()=>{setFamily('personal');setAnnual(false);setError('')}}>{family==='personal'&&<motion.span layoutId="pricing-workspace-pill" className="pill" transition={TACTILE_SPRING}/>}<strong>Personal Finance</strong></button>
     <button type="button" className={`pricing-family-option ${family==='ca'?'selected':''}`} aria-pressed={family==='ca'} onClick={()=>{setFamily('ca');setAnnual(false);setError('')}}>{family==='ca'&&<motion.span layoutId="pricing-workspace-pill" className="pill" transition={TACTILE_SPRING}/>}<strong>CA Workspace</strong></button>
    </div>
   </div>
   <div className="pricing-public-field">
    <span className="pricing-public-label">Billing</span>
    <div className="pricing-period" data-annual={annual} role="group" aria-label="Billing interval">
     <button type="button" className={`pricing-period-option ${!annual?'selected':''}`} aria-pressed={!annual} onClick={()=>setAnnual(false)}>{!annual&&<motion.span layoutId="pricing-interval-pill" className="pill" transition={TACTILE_SPRING}/>}<b>Monthly</b></button>
     <button type="button" className={`pricing-period-option ${annual?'selected':''}`} aria-pressed={annual} disabled={!annualAvailable} onClick={()=>setAnnual(true)}>{annual&&<motion.span layoutId="pricing-interval-pill" className="pill" transition={TACTILE_SPRING}/>}<b>Yearly</b></button>
    </div>
   </div>
  </div>}
  {lockedFamily&&<div className="pricing-locked-context">
   <div><span className="pricing-context-eyebrow">COMPARING FOR</span><strong>{family==='ca'?'CA Workspace':'Personal Finance'}</strong></div>
   <div className="pricing-context-current"><span>Current plan</span><strong>{currentPlan?.name||'Plan details unavailable'}</strong></div>
  </div>}
  {lockedFamily&&<div className="pricing-step pricing-billing-step">
   <div className="pricing-step-heading">
    <span className="pricing-step-number">01</span>
    <div><h3>Choose your billing interval</h3><p>Processing and upload limits reset monthly, even on yearly plans.</p></div>
   </div>
   <div className="pricing-period" data-annual={annual} role="group" aria-label="Billing interval">
    <button type="button" className={`pricing-period-option ${!annual?'selected':''}`} aria-pressed={!annual} onClick={()=>setAnnual(false)}>Monthly</button>
    <button type="button" className={`pricing-period-option ${annual?'selected':''}`} aria-pressed={annual} disabled={!annualAvailable} onClick={()=>setAnnual(true)}>Yearly <span>Billed annually</span></button>
   </div>
  </div>}
  {lockedFamily&&<p className="pricing-purchase-notice">
   {family==='personal'
    ?'Personal plans organise your own financial accounts. Professional client processing needs a CA workspace.'
    :'CA plans cover client statements, reconciliation, ledger mapping and accounting exports. Client records are distinct from personal bank accounts.'}
  </p>}
  <p className="muted billing-currency" role="status">{!currenciesReady?'Checking currency…':suggestion&&suggestion!==currency
   ?`Local billing in ${suggestion} is unavailable; prices are shown in ${currency}.`
   :lockedFamily?(suggestion?`Prices and checkout are in ${currency}, selected for your location.`:`Prices and checkout are in ${currency}.`)
   :`Prices shown in ${currency}. Final total confirmed at checkout.`}</p>
  {family==='ca'&&lockedFamily==='ca'&&!lockedWorkspaceId&&paymentReady&&<label className="client-pick pricing-workspace-pick">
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
  {lockedFamily&&<div className="pricing-results-head"><div><span className="pricing-context-eyebrow">02 / YOUR OPTIONS</span><h3>{family==='personal'?'Personal Finance plans':'CA Workspace plans'}</h3></div><p>Compare price, monthly allowances and what each tier includes.</p></div>}
  {!lockedFamily&&<div className="pricing-results-head"><div><span className="pricing-context-eyebrow">WORKSPACE PLANS</span><h3>{family==='personal'?'Personal Finance':'CA Workspace'}</h3></div><p>Compare {annual?'yearly':'monthly'} prices and monthly processing allowances.</p></div>}
  <div className={`pricing-grid pricing-grid-${family} pricing-plan-grid`}>
   {visible.map(p=>{
    const code=p.code.replace('_annual','');
    const isCurrent=currentPlanCode===p.code;
    const isCurrentTier=currentPlanCode?.replace('_annual','')===code;
    const localPrice=priceFor(currencyCatalog,'plans',p.code,currency,p.amount_inr_paise,p.razorpay_plan_id);
    const purchasable=currenciesReady&&paymentReady&&canPurchase&&p.active&&Boolean(localPrice)&&(currency!=='INR'||Boolean(p.razorpay_plan_id));
    const isFree=p.amount_inr_paise===0;
    const isSuggested=code===(family==='ca'?'ca_solo':'personal_plus');
    return <article className={`card plan-card pricing-plan ${isCurrentTier?'is-current':''} ${isSuggested?'is-suggested':''}`} key={p.code}>
     <div className="pricing-plan-top">
      <div className="plan-heading">
       <div><p className="pricing-plan-family">{family==='ca'?'PRACTICE':'PERSONAL'}</p><h3 className="plan-name">{p.name}</h3></div>
       {isCurrent?<span className="current-plan">Current plan</span>:isCurrentTier?<span className="current-plan">Your tier</span>:isSuggested?<span className="pricing-tier-label">Suggested</span>:null}
      </div>
      <p className="plan-audience">{planAudience[code]||'Statement processing'}</p>
      <div className="pricing-price-line"><p className="plan-price">{isFree?'Free':localPrice?formatMinor(localPrice.amount_minor,currency):`Unavailable in ${currency}`}</p>
       {!isFree&&localPrice&&<span className="pricing-period-suffix">/{annual?'year':'month'}</span>}
      </div>
      {lockedFamily&&<p className="pricing-price-context">{isFree?'No subscription payment':annual?'Billed once yearly; allowances renew monthly':'Billed monthly'}</p>}
     </div>
     <div className="pricing-allowances" aria-label={`${p.name} processing limits`}>
      <div><span>Uploads / month</span><strong>{p.upload_limit==null?'—':Number(p.upload_limit).toLocaleString('en-IN')}</strong></div>
      <div><span>Pages / month</span><strong>{p.page_limit==null?'—':Number(p.page_limit).toLocaleString('en-IN')}</strong></div>
      {family==='ca'&&<div><span>Clients</span><strong>{p.client_limit==null?'—':Number(p.client_limit).toLocaleString('en-IN')}</strong></div>}
     </div>
     <div className="pricing-feature-group"><h4>{lockedFamily?"What's included":"Highlights"}</h4>
      <ul>{(lockedFamily?planBullets(p):publicHighlights(p)).map(item=><li key={item}><Check size={16} aria-hidden="true"/><span>{item}</span></li>)}</ul>
     </div>
     <div className="pricing-plan-action">
      {isFree
       ?hasPaidPlan
        ?<span className="pricing-action-note">Included in your current plan</span>
        :<Link className="btn primary" href={lockedFamily?billingDestination(family==='ca'?'ca':'personal',workspace):family==='ca'?'/signup?next=%2Fworkspaces%2Fnew':'/signup'}>{isCurrent?'Open workspace':'Start free'}</Link>
       :isCurrentTier
        ?<Link className="btn primary" href={billingDestination(family==='ca'?'ca':'personal',workspace)}>Manage plan</Link>
        :family==='ca'&&!lockedFamily&&!workspace&&paymentReady
         ?<Link className="btn pricing-plan-setup" href="/workspaces/new">Set up a CA workspace</Link>
         :purchasable
          ?<button className="btn primary" disabled={!!busy} onClick={()=>checkout(p.code)}>{busy===p.code?'Opening checkout…':'Choose plan'}</button>
          :<span className="pricing-action-note">{!paymentReady?'Checkout temporarily unavailable':!canPurchase?'Practice owner manages purchases':!currenciesReady?'Checking price availability…':'Not available for this currency'}</span>}
     </div>
    </article>;
   })}
  </div>
  {visible.length===0&&<p className="status" role="status">No plans are currently available for this selection.</p>}
  {family==='ca'&&lockedFamily==='ca'&&packs.length>0&&paymentReady&&<section className="card extra-page-section">
   <div className="extra-page-intro">
    <h2>Extra processing pages</h2>
    <p className="muted">For active paid CA workspaces. Credits stay with the purchasing workspace, never expire, and are used after the monthly page allowance.</p>
    {!workspaceIsPaid&&<p className="pricing-pack-gate">Choose a paid CA plan before buying extra page credits.</p>}
   </div>
   <div className="page-pack-grid" aria-label="Extra processing page packs">{packs.filter(p=>p.active).map(p=>{const localPrice=priceFor(currencyCatalog,'packs',p.code,currency,p.amount_inr_paise);return <article className="page-pack-card" key={p.code} aria-label={p.name}>
    <h3 className="page-pack-title"><span className="page-pack-count">{p.pages.toLocaleString('en-IN')}</span><span className="page-pack-unit">pages</span></h3>
    <div className="page-pack-purchase"><p className="page-pack-price">{localPrice?formatMinor(localPrice.amount_minor,currency):`Unavailable in ${currency}`}</p><p className="page-pack-note">One-time credit pack</p></div>
    {workspaceIsPaid?<button type="button" className="btn page-pack-action" disabled={!!busy||!canPurchase||!p.active||!currenciesReady||!localPrice} onClick={()=>checkout(p.code,true)}>{busy===p.code?'Opening checkout…':'Buy pages'}</button>
    :<span className="page-pack-requirement">Paid CA plan required</span>}
   </article>})}</div>
  </section>}
  {family==='ca'&&!lockedFamily&&packs.some(p=>p.active)&&paymentReady&&<p className="pricing-public-pack-note">Need more pages? Extra credits are available with an active paid CA workspace.</p>}
  <p className="muted plan-terms-footnote">{lockedFamily?'Processing limits reset each UTC month, including on annual plans. Unused monthly pages do not roll over.':'Monthly allowances reset each UTC month, including on yearly plans. Unused pages do not roll over.'}</p>
  <nav className="plan-policy-links" aria-label="Purchase policies"><Link href="/terms">Plan terms</Link><Link href="/terms#refunds">Refunds &amp; cancellation</Link></nav>
 </section>;
}
