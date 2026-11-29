"use client";
import {indiaCalendarDate} from '@/lib/india';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceTasks.module.css';
import {FormEvent,useCallback,useEffect,useMemo,useRef,useState} from "react";
import Link from "next/link";
import {formatCurrencyDecimal,sumDecimals} from "@/lib/decimal-format";
import PersonalPlanning from "../../components/PersonalPlanning";
import BudgetTemplate from "../../components/BudgetTemplate";
import ConfirmAction from "../../components/ConfirmAction";

type Budget={budget_id:string;name:string;category_id:string|null;category_name:string;currency:string;monthly_limit:string;spent:string;remaining:string;utilization:string;rollover:boolean;carry:string;allowance:string;committed?:string;discretionary?:string};
type Category={id:string;name:string;kind:string};
type Payload={budgets?:Budget[];categories?:Category[];advancedBudgeting?:boolean;activeBudgetLimit?:number|null;commitmentsStatus?:"available"|"unavailable"|"plan"|"historical";error?:string};

const monthKey=()=>indiaCalendarDate().slice(0,7);
const currency=(value:string,code:string)=>formatCurrencyDecimal(value,code);

export default function BudgetsPage(){
 const [month,setMonth]=useState(monthKey());
 const [budgets,setBudgets]=useState<Budget[]>([]);
 const [categories,setCategories]=useState<Category[]>([]);
 const [name,setName]=useState("");
 const [categoryId,setCategoryId]=useState("");
 const [limit,setLimit]=useState("");
 const [rollover,setRollover]=useState(false);
 const [code,setCode]=useState("INR");
 const [loading,setLoading]=useState(true);
 const [dataReady,setDataReady]=useState(false);
 const [saving,setSaving]=useState(false);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [advancedBudgeting,setAdvancedBudgeting]=useState(false);
 const [commitmentsStatus,setCommitmentsStatus]=useState<Payload["commitmentsStatus"]>();
 const [activeBudgetLimit,setActiveBudgetLimit]=useState<number|null>(3);

 const request=useRef<AbortController|null>(null);
 const [renderedScope,setRenderedScope]=useState(month);
 if(renderedScope!==month){setRenderedScope(month);setLoading(true);setDataReady(false);setError('');setBudgets([]);setCategories([]);}
 const loadData=useCallback(()=>{
 request.current?.abort();const controller=new AbortController();request.current=controller;
 setDataReady(false);

return fetch("/api/budgets?month="+encodeURIComponent(month),{cache:"no-store",signal:controller.signal}).then(async (response)=>{
const data=await response.json().catch(()=>({})) as Payload;
if(controller.signal.aborted)return;
if(!response.ok)throw new Error(data.error||"Could not load budgets.");
setBudgets(data.budgets||[]);
setCommitmentsStatus(data.commitmentsStatus);
setCategories(data.categories||[]);
setAdvancedBudgeting(data.advancedBudgeting===true);
setActiveBudgetLimit(data.activeBudgetLimit??null);
setDataReady(true);
}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Could not connect. Please retry.")}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});},[month]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");return loadData(...args)};

 useEffect(()=>{void loadData();return()=>request.current?.abort()},[loadData]);

 async function create(event:FormEvent){
  event.preventDefault();if(saving||loading||!dataReady)return;setSaving(true);setError("");setMessage("");
  try{
   const response=await fetch("/api/budgets",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,categoryId:categoryId||null,monthlyLimit:limit,currency:code,rollover})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"Could not create budget.");
   setName("");setCategoryId("");setLimit("");setRollover(false);setMessage("Budget created.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not save budget.")}
  finally{setSaving(false)}
 }

 async function remove(id:string){
  setBusy(id);setError("");setMessage("");
  try{
   const response=await fetch("/api/budgets?id="+encodeURIComponent(id),{method:"DELETE",signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"Could not delete budget.");
   setBudgets(items=>items.filter(item=>item.budget_id!==id));setMessage("Budget deleted.");return true;
  }catch(e){setError(e instanceof Error?e.message:"Could not delete budget.");return false;}
  finally{setBusy("")}
 }

 const currencyTotals=useMemo(()=>{
  const totals=new Map<string,{limits:string[];count:number}>();
  for(const budget of budgets){
   const current=totals.get(budget.currency)||{limits:[],count:0};
   current.limits.push(budget.monthly_limit||"0");current.count+=1;totals.set(budget.currency,current);
  }
  return [...totals.entries()].map(([currencyCode,total])=>[currencyCode,{limit:sumDecimals(total.limits),count:total.count}] as const).sort(([a],[b])=>a.localeCompare(b));
 },[budgets]);

 return <main className={"shell dashboard budgets-page "+styles.planning+' '+styles.budgets}>
  <PageHeader iconKey="budgets" className={styles.header}><div><h1>Budgets</h1><p className="muted">Set a monthly budget and compare it with categorised spending. Transaction amounts stay unchanged.</p></div><Link className="btn" href="/analytics">Open analytics</Link></PageHeader>

  <section className={styles.scopePanel}>
   <div className={styles.monthScope}><div><h2>Month</h2><p className="muted">Spending is calculated in each budget&apos;s currency; currencies are never combined.</p></div><label>Budget month<input type="month" required value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}} max={monthKey()}/></label></div>
  </section>

  {error&&<div role="alert" className="status warn">{error} <button type="button" className="btn small" onClick={()=>void load()}>Retry</button></div>}
  {message&&<div role="status" className="status ok">{message}</div>}

  <details className={styles.templateDisclosure}><summary>Start with recent spending</summary><p>Generate a reviewable starting point from average category spending in the last two completed months. No limits are saved until you select and apply them.</p><BudgetTemplate onApplied={load}/></details>

  <section className={styles.budgetSummary} aria-label="Monthly budget limits"><div className="card"><h2>{new Date(month+"-01T00:00:00Z").toLocaleDateString("en",{month:"long",year:"numeric",timeZone:"UTC"})}</h2><p className="muted">Separate limits by currency. Because budgets can overlap, spent amounts are not summed here.</p><div className="metric">{dataReady?budgets.length:'—'}</div><p className="muted">{dataReady?`active budget${budgets.length===1?'':'s'}`:'Budget counts unavailable'}</p>{dataReady&&currencyTotals.length>0&&<dl className="report-facts">{currencyTotals.map(([currencyCode,total])=><div key={currencyCode}><dt>{currencyCode}</dt><dd>{formatCurrencyDecimal(total.limit,currencyCode)} across {total.count} budget{total.count===1?'':'s'} · Combined limits, not unique spending</dd></div>)}</dl>}</div></section>
  <div className={styles.directory}><aside className={styles.directoryEditor} aria-label="Budget creation"><details className={styles.createDisclosure} open={dataReady&&budgets.length===0}><summary>Create a budget</summary>   <form className="card" onSubmit={create} aria-busy={saving}>
    <h2>Create a limit</h2>
    <div className="form-stack">
     <label>Budget name<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Food & dining"/></label>
     <label>Category<select value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">All expenses</option>{categories.filter(c=>c.kind==="expense").map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
     <div className="grid grid2"><label>Monthly limit<input required inputMode="decimal" pattern="\d+(\.\d{1,2})?" value={limit} onChange={e=>setLimit(e.target.value)} placeholder="25000.00"/></label><label>Currency<input required maxLength={3} pattern="[A-Za-z]{3}" value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/></label></div>
     <label className="rollover-choice"><input type="checkbox" checked={rollover} disabled={!advancedBudgeting} onChange={e=>setRollover(e.target.checked)}/>Carry unused budget and overspending into the next month (Plus)</label>
     <button className="btn primary" disabled={saving||loading||!dataReady||(!advancedBudgeting&&activeBudgetLimit!==null&&budgets.length>=activeBudgetLimit)}>{saving?"Saving…":"Create budget"}</button>
     {!advancedBudgeting&&<p className="muted">Free includes up to {activeBudgetLimit??3} active budgets. <Link href="/settings?tab=billing&billingView=plans">Plus removes the active-budget limit.</Link></p>}
    </div>
   </form></details></aside>


  <section className={"card section-space "+styles.directoryRecords} aria-busy={loading}>
   <div className="section-head"><div><h2>Budget progress</h2><p className="muted">Confirmed transfers and card repayments are excluded from spending. Linked purchase refunds reduce spending when received.</p>{dataReady&&commitmentsStatus==="available"&&<p className="muted">Estimated committed subscription spend and remaining discretionary budget are forecasts from recently observed payments, not posted or guaranteed charges. <Link href="/plan?tab=subscriptions">See subscriptions</Link>.</p>}{dataReady&&commitmentsStatus==="unavailable"&&<p role="status" className="status warn">Upcoming subscription estimates could not load. Remaining budget excludes no projected charges.</p>}</div></div>
   {loading?<p role="status" className="muted">Loading budgets…</p>:!dataReady?<div className="empty-state" role="status"><h3>Budget summary unavailable</h3><p className="muted">Monthly limits and spending could not be verified. Use Retry above rather than treating these figures as zero.</p></div>:budgets.length===0?<div className="empty-state"><h3>No budgets yet</h3><p className="muted">Add a monthly budget above. Your existing transactions will stay unchanged.</p></div>:<TableFrame label="Budget records" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Budget</th><th scope="col" className="numeric">Monthly limit</th><th scope="col" className="numeric">Spent</th><th scope="col" className="numeric">Remaining</th>{commitmentsStatus==="available"&&<><th scope="col" className="numeric">Estimated commitments</th><th scope="col" className="numeric">Discretionary remaining</th></>}<th scope="col" className="numeric">Usage</th><th scope="col">Actions</th></tr></thead><tbody>{budgets.map(b=>{const reported=Number(b.utilization);const utilization=b.utilization!=null&&String(b.utilization).trim()!==''&&Number.isFinite(reported)?Math.max(0,reported):null;return <tr key={b.budget_id}><td data-label="Budget"><strong>{b.name}</strong><div className="muted">{b.category_name}{b.rollover?" · Rollover":""}</div>{b.rollover&&<div className="field-hint">Carry: {currency(b.carry||"0",b.currency)}</div>}</td><td data-label="Monthly limit">{currency(b.allowance||b.monthly_limit,b.currency)}</td><td data-label="Spent">{currency(b.spent,b.currency)}</td><td data-label="Remaining" className={Number(b.remaining)<0?"negative":""}>{currency(b.remaining,b.currency)}</td>{commitmentsStatus==="available"&&<><td data-label="Estimated commitments">{b.committed!==undefined?currency(b.committed,b.currency):"—"}</td><td data-label="Discretionary remaining">{b.discretionary!==undefined?currency(b.discretionary,b.currency):"—"}</td></>}<td data-label="Usage">{utilization===null?<span className="muted">Unavailable</span>:<div className="budget-usage" data-over-limit={utilization>100}><strong>{Math.round(utilization)}%</strong><meter min={0} max={100} value={Math.min(100,utilization)} aria-label={b.name+' budget usage'} aria-valuetext={Math.round(utilization)+' percent used'}/>{utilization>100&&<small>Over limit</small>}</div>}</td><td data-label="Action"><ConfirmAction label="Delete" title="Delete this budget?" description="The budget limit will be removed. Your transaction data and categories are not changed." confirmLabel="Delete budget" error={error} busy={busy===b.budget_id} disabled={Boolean(busy&&busy!==b.budget_id)} onConfirm={()=>remove(b.budget_id)}/></td></tr>})}</tbody></table></TableFrame>}
 </section></div>
 <div className={styles.goalsSection}><PersonalPlanning mode="goals"/></div>
 </main>;
}
