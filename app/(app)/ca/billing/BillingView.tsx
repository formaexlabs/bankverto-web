"use client";
import {formatMinor} from '@/lib/currencies';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import {formatDate} from "@/lib/display-date";
import {useCallback,useEffect,useState} from "react";
import Link from "../CAWorkspaceLink";
import SubscriptionActions from '../../billing/SubscriptionActions';
import PendingCheckoutActions from '../../billing/PendingCheckoutActions';
import CAWorkspaceSwitcher from "../CAWorkspaceSwitcher";

type Usage={
  plan_code:string|null;plan_name:string|null;upload_limit:number|null;page_limit:number|null;pages_used:number;payg_balance:number;
  seat_limit:number|null;seats_used:number;client_limit:number|null;clients_used:number;
  subscription_status:string;current_period_start:string|null;current_period_end:string|null;cancel_at_period_end:boolean;
};
type Subscription={billing_currency?:string;current_period_end?:string|null;plan_code?:string|null;id:string;status:string;cancel_at_period_end:boolean;razorpay_subscription_id:string|null};
type LedgerEntry={id:string;pages_delta:number;reason:string;expires_at:string|null;created_at:string;payment_transaction_id:string|null};
type Payment={id:string;kind:string;status:string;amount_inr_paise:number;currency:string;created_at:string;metadata?:Record<string,unknown>|null};
type Payload={plans?:{code:string;name:string;billing_interval:string}[];workspace?:{workspace_id:string;workspace_name:string;role:string;is_owner:boolean};usage?:Usage|null;subscription?:Subscription|null;pending_checkout?:{id:string}|null;ledger?:LedgerEntry[];payments?:Payment[];error?:string};

const number=(value:number|null|undefined)=>value==null?"Unlimited":Number(value).toLocaleString();
const money=(paise:number,currency="INR")=>formatMinor(Number(paise||0),currency||'INR');

export default function CABillingPage(){
 const [data,setData]=useState<Payload|null>(null);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);

 const loadData=useCallback(()=>{
return fetch("/api/ca/billing"+window.location.search,{cache:"no-store"}).then(async (response)=>{
const payload=await response.json().catch(()=>({})) as Payload;
if(!response.ok)throw new Error(payload.error||"Could not load CA workspace usage.");
setData(payload);
}).catch(e=>{setError(e instanceof Error?e.message:"Could not connect. Please retry.");}).finally(()=>{setLoading(false);});},[]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");setData(null);return loadData(...args)};

 useEffect(()=>{void loadData()},[loadData]);

 const usage=data?.usage??null;
 const payments=data?.payments??[];
 const ledger=data?.ledger??[];
 const planCode=usage?.plan_code||"ca_free";
 const paid=planCode!=="ca_free";
 const pageLimit=usage?.page_limit;
 const remaining=pageLimit==null?null:Math.max(0,Number(pageLimit)-Number(usage?.pages_used||0));
 const credit=Number(usage?.payg_balance||0);

 return <main className={"page ca-page "+styles.desk+" "+styles.billingDesk}>
  <PageHeader iconKey="billing" className={styles.header}>
   <div><h1>Billing and usage</h1><p className="muted">Check this practice&apos;s plan, page allowance and payment history.</p></div>
   <div className="section-actions"><CAWorkspaceSwitcher/><Link className="btn" href="/ca/settings?tab=billing&billingView=plans">Compare plans</Link></div>
  </PageHeader>

  {error&&<div className="status warn" role="alert">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>}
  {loading?<section className="card" role="status" aria-live="polite">Loading billing and usage…</section>:usage&&<>
   <section className={"summary-strip billing-summary ca-billing-summary "+styles.billingSummary} aria-label="CA workspace usage">
    <div className="card ca-plan-summary"><div className="eyebrow">Current plan</div><div className="ca-plan-identity"><strong className="ca-plan-value">{usage.plan_name||"Free"}</strong><span className="ca-plan-status">{paid?(usage.subscription_status||"Subscription").replaceAll("_"," "):"No paid subscription"}</span></div>{(usage.cancel_at_period_end||data?.subscription?.cancel_at_period_end)&&<p className="muted ca-plan-footnote">Renewal cancelled</p>}{paid&&(usage.current_period_end||data?.subscription?.current_period_end)&&<p className="muted ca-plan-footnote">Current period ends {formatDate(usage.current_period_end||data?.subscription?.current_period_end||'')}</p>}</div>
    <div className="card"><div className="eyebrow">Processing pages</div><strong>{Number(usage.pages_used||0).toLocaleString()} / {number(pageLimit)}</strong><p className="muted">{remaining==null?"No page limit":`${remaining.toLocaleString()} plan pages remaining`}{credit>0?` · ${credit.toLocaleString()} PAYG pages available`:""}</p><p className="muted">Monthly uploads: {usage.upload_limit==null?'By agreement':Number(usage.upload_limit).toLocaleString('en-IN')}</p></div>
    <div className="card"><div className="eyebrow">Workspace capacity</div><strong>{usage.clients_used} {usage.clients_used===1?'client':'clients'}</strong><p className="muted">Client limit: {number(usage.client_limit)}</p><details><summary>Existing member allowance</summary><p className="muted">{usage.seats_used} of {number(usage.seat_limit)} staff seats used. Client-scoped members are separate from staff seats.</p></details></div>
   </section>

   <nav className={styles.billingLinks} aria-label="Practice billing sections"><a href="#page-balance">Extra page balance</a><a href="#payments">Payment history</a></nav>
   {data?.workspace?.is_owner===true&&data.pending_checkout&&<section className="card"><h2>Unfinished checkout</h2><p className="muted">This practice has a checkout that was not paid. Resume it, cancel it, or choose another plan to replace it.</p><PendingCheckoutActions id={data.pending_checkout.id} resumeHref={"/ca/billing/upgrade?workspaceId="+encodeURIComponent(data.workspace.workspace_id)} onCancelled={()=>void load()}/></section>}
   {data?.workspace?.is_owner===true&&data.subscription?.razorpay_subscription_id&&['active','authenticated','pending','halted','paused'].includes(data.subscription.status)&&<section className="card"><h2>Manage subscription</h2><SubscriptionActions key={data.subscription.id} changeable={['active','authenticated'].includes(data.subscription.status)} periodEnd={data.subscription.current_period_end} onChanged={()=>void loadData()} currency={data.subscription.billing_currency||'INR'} upgradeHref={"/ca/upgrade"+(data.workspace?.workspace_id?`?workspaceId=${encodeURIComponent(data.workspace.workspace_id)}`:"")} id={data.subscription.id} cancelled={data.subscription.cancel_at_period_end} currentCode={data.subscription.plan_code||planCode} plans={(data.plans||[]).map(p=>({code:p.code,name:p.name+' ('+p.billing_interval+')'}))}/></section>}
   {data?.workspace&&!data.workspace.is_owner&&<p className="status">Only the practice owner can cancel or change this subscription.</p>}
   <section id="page-balance" className="card section-space">
    <div className="section-head"><div><h2>Extra page balance</h2><p className="muted">Extra page credits are used after your plan&apos;s page allowance runs out.</p></div><Link className="btn" href={"/ca/billing/upgrade"+(data?.workspace?.workspace_id?`?workspaceId=${encodeURIComponent(data.workspace.workspace_id)}`:"")}>Buy pages</Link></div>
    <div className="metric">{credit.toLocaleString()}</div>
    {ledger.length>0&&<TableFrame label="Billing history" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Date</th><th scope="col" className="numeric">Change</th><th scope="col">Reason</th><th scope="col">Expiry</th></tr></thead><tbody>{ledger.slice(0,20).map(item=><tr key={item.id}><td data-label="Date">{formatDate(item.created_at)}</td><td data-label="Change">{Number(item.pages_delta)>0?"+":""}{Number(item.pages_delta).toLocaleString()}</td><td data-label="Reason">{item.reason.replaceAll("_"," ")}</td><td data-label="Expiry">{item.expires_at?formatDate(item.expires_at):"—"}</td></tr>)}</tbody></table></TableFrame>}
   </section>

   <section id="payments" className="card section-space">
    <h2>Payment history</h2>
    {payments.length===0?<p className="muted">No CA payments have been recorded for this workspace.</p>:<TableFrame label="Billing history" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col" className="numeric">Amount</th><th scope="col">Status</th></tr></thead><tbody>{payments.map(payment=><tr key={payment.id}><td data-label="Date">{formatDate(payment.created_at)}</td><td data-label="Type">{payment.kind.replaceAll("_"," ")}</td><td data-label="Amount">{money(payment.amount_inr_paise,payment.currency)}</td><td data-label="Status">{payment.status.replaceAll("_"," ")}</td></tr>)}</tbody></table></TableFrame>}
   </section>
  </>}
 </main>;
}


