"use client";
import type {AccountStatementHealth} from '@/lib/account-statement-health';
import {formatCurrencyDisplay} from '@/lib/decimal-format';
import {formatDate} from '@/lib/display-date';
import ActionIcon from '@/app/components/ActionIcon';
import {validAccountRows,validAccountCapacity} from '@/lib/workspace-directory-contract';
import RowActions from '@/app/components/RowActions';
import TableFrame from "@/app/components/TableFrame";
import styles from '@/app/components/WorkspaceTasks.module.css';
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import ConfirmAction from "../../components/ConfirmAction";

export type Account={id:string;name:string;institution:string|null;account_type:string;currency:string;last4:string|null;active:boolean;statementCount:number;statementHealth?:Omit<AccountStatementHealth,"history">|null};
export type Payload={accounts?:Account[];capacity?:{limit:number|null;known:boolean;planCode:string|null};error?:string};
const labels:Record<string,string>={bank:"Bank account",credit_card:"Credit card",cash:"Cash",wallet:"Wallet",investment:"Investment",other:"Other"};

/** Interactive accounts directory. `initial` is loaded on the server; null means the server read failed and the client retries. */
export default function AccountsClient({initial}:{initial:Payload|null}){
 const [accounts,setAccounts]=useState<Account[]>(initial?.accounts??[]);
 const [search,setSearch]=useState('');
 const [accountFilter,setAccountFilter]=useState<'all'|'active'|'archived'>('all');
 const visible=accounts.filter(account=>(accountFilter==='all'||account.active===(accountFilter==='active'))&&[account.name,account.institution,account.currency,account.last4].some(value=>value?.toLowerCase().includes(search.trim().toLowerCase())));
 const [capacity,setCapacity]=useState<Payload['capacity']>(initial?initial.capacity:undefined);
 const activeCount=accounts.filter(account=>account.active).length;
 const capacityReady=capacity?.known===true;
 const atCapacity=capacityReady&&typeof capacity?.limit==='number'&&activeCount>=capacity.limit;
 const [name,setName]=useState(""),[institution,setInstitution]=useState(""),[type,setType]=useState("bank"),[currency,setCurrency]=useState("INR"),[last4,setLast4]=useState("");
 const [loading,setLoading]=useState(initial===null),[saving,setSaving]=useState(false),[busy,setBusy]=useState(""),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [accountsReady,setAccountsReady]=useState(initial!==null);
 const [createOpen,setCreateOpen]=useState(initial!==null&&(initial.accounts?.length??0)===0);
 const createTouched=useRef(false);
 const request=useRef<AbortController|null>(null);
 const [editing,setEditing]=useState(""),[rename,setRename]=useState("");

 const loadData=useCallback(()=>{
request.current?.abort();const controller=new AbortController();request.current=controller;
return fetch("/api/accounts?include=statement-health",{cache:"no-store",signal:controller.signal}).then(async (r)=>{
const d=await r.json().catch(()=>({})) as Payload;
if(controller.signal.aborted)return;
if(!r.ok)throw Error(d?.error||"Could not load accounts.");
if(!d||!validAccountRows(d.accounts))throw Error("Account records could not be verified. Please retry.");
setAccounts(d.accounts!);
if(!validAccountCapacity(d.capacity))d.capacity=undefined;
setCapacity(d.capacity);
setAccountsReady(true);
}).catch(e=>{
 if(controller.signal.aborted)return;
 setAccounts([]);setCapacity(undefined);setAccountsReady(false);
 setError(e instanceof Error?e.message:"Could not connect. Please retry.");
}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});},[]);
 const load=(...args:Parameters<typeof loadData>)=>{setLoading(true);setError("");setAccountsReady(false);return loadData(...args)};
 useEffect(()=>{if(initial===null)void loadData();return()=>request.current?.abort()},[loadData,initial]);
 // Wide screens keep the creation form open in the side rail; narrow screens keep it folded unless there are no accounts. A manual toggle always wins.
 useEffect(()=>{if(createTouched.current||loading||!accountsReady)return;setCreateOpen(accounts.length===0||window.matchMedia('(min-width:1500px)').matches)},[loading,accountsReady,accounts.length]);

 async function create(e:FormEvent){e.preventDefault();if(saving||loading||!accountsReady||!capacityReady||atCapacity)return;setSaving(true);setError("");setMessage("");try{const r=await fetch("/api/accounts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,institution:institution||null,accountType:type,currency,last4:last4||null})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not create account.");setName("");setInstitution("");setLast4("");const linked=Number(d.linkedStatements||0);setMessage(linked>0?`Financial account created and linked ${linked} matching statement${linked===1?"":"s"}.`:"Financial account created.");await load()}catch(e){setError(e instanceof Error?e.message:"Could not create account.")}finally{setSaving(false)}}

 async function toggle(account:Account){setBusy(account.id);setError("");setMessage("");try{const r=await fetch("/api/accounts",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:account.id,name:account.name,institution:account.institution,accountType:account.account_type,currency:account.currency,last4:account.last4,active:!account.active})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not update account.");setAccounts(items=>items.map(x=>x.id===account.id?{...x,active:!x.active}:x));setMessage(account.active?"Account archived. Existing statement links are preserved.":"Account restored.")}catch(e){setError(e instanceof Error?e.message:"Could not update account.")}finally{setBusy("")}}

 async function saveName(account:Account){const newName=rename.trim();if(!newName||newName.length>120)return;setBusy(account.id);setError("");try{const r=await fetch("/api/accounts",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:account.id,name:newName,institution:account.institution,accountType:account.account_type,currency:account.currency,last4:account.last4,active:account.active})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Rename failed");setEditing("");setAccounts(items=>items.map(x=>x.id===account.id?{...x,name:newName}:x));setMessage("Account renamed.")}catch(e){setError(e instanceof Error?e.message:"Could not rename account.")}finally{setBusy("")}}
 async function removeAccount(account:Account){setBusy(account.id);setError("");try{const r=await fetch("/api/accounts/"+encodeURIComponent(account.id),{method:"DELETE"});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Delete failed");setAccounts(items=>items.filter(x=>x.id!==account.id));setMessage("Account removed. Statements and transactions were preserved and are now unassigned.");return true}catch(e){setError(e instanceof Error?e.message:"Could not delete account.");return false}finally{setBusy("")}}
 return <div className={"shell dashboard accounts-page "+styles.planning} style={{display:"flex",flexDirection:"column",gap:16}}>
  <div className="workspace-card" style={{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:16}}>
   <div>
    <span className="caldera-chip-lemon" style={{marginBottom:8}}>Personal Finance</span>
    <h1 className="caldera-compact-heading">Financial accounts</h1>
    <p className="muted" style={{margin:"6px 0 0",fontSize:14}}>Organise your own statements by bank, card or wallet. Client bookkeeping belongs in a CA workspace.</p>
   </div>
   <Link className="capsule-btn capsule-outline" style={{height:42,padding:"8px 18px",fontSize:14}} href="/transactions?tab=statements">View Statements</Link>
  </div>
  {error&&<div role="alert" className="status warn">{error} <button className="btn small" type="button" onClick={()=>void load()}>Retry</button></div>}
  {message&&<div role="status" className="status ok">{message}</div>}

  {accountsReady&&!loading&&<section className="record-summary" aria-label="Account summary" style={{marginBottom:0}}><div className="workspace-card"><span>Active accounts</span><strong className="display-font tabular-nums">{activeCount}</strong></div><div className="workspace-card"><span>Archived accounts</span><strong className="display-font tabular-nums">{accounts.length-activeCount}</strong></div><div className="workspace-card"><span>Plan account limit</span><strong className="display-font tabular-nums">{capacityReady?capacity?.limit??'No cap':'—'}</strong></div></section>}
  <div className={styles.directory}><aside className={styles.directoryEditor} aria-label="Account creation"><details className="account-add-layout account-create" open={createOpen} onToggle={event=>{const next=event.currentTarget.open;if(next!==createOpen){createTouched.current=true;setCreateOpen(next)}}}><summary>Add an account<ActionIcon name="disclosure"/></summary>
   <form className="workspace-card" onSubmit={create} aria-busy={saving}>
    {capacity?.known&&<p className="muted" role="status" style={{margin:"0 0 12px",fontSize:13}}>{activeCount.toLocaleString('en-IN')} active {activeCount===1?'account':'accounts'} · {capacity.limit===null?'No plan account cap':`${capacity.limit} allowed on this plan`}</p>}
    {accountsReady&&!capacityReady&&<p className="status warn" role="status">Account capacity could not be verified. Refresh before creating an account. Your existing accounts remain available.</p>}
    {atCapacity&&<p className="status warn">You have reached your active-account limit. Archive an existing account or <Link href="/pricing?family=personal">compare Personal plans</Link> before adding another.</p>}
    <div className="form-stack">
    <label>Display name<input value={name} onChange={e=>setName(e.target.value)} required maxLength={120} placeholder="e.g. HDFC salary account"/></label>
    <label>Institution<input value={institution} onChange={e=>setInstitution(e.target.value)} maxLength={160} placeholder="Bank or provider (optional)"/></label>
    <div className="grid grid2"><label>Type<select value={type} onChange={e=>setType(e.target.value)}>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Currency<input value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase())} required maxLength={3} pattern="[A-Za-z]{3}"/></label></div>
    <label>Account suffix<input value={last4} onChange={e=>setLast4(e.target.value)} maxLength={8} pattern="[A-Za-z0-9]{2,8}" placeholder="2–8 character suffix, optional"/></label>
    <button className="capsule-btn capsule-primary" disabled={saving||loading||!accountsReady||!capacityReady||atCapacity}>{saving?"Creating…":"Create account"}</button>
   </div></form>
  </details></aside>

  <section className={"workspace-card "+styles.directoryRecords} aria-busy={loading}><div className="section-head"><div><h2>Your accounts</h2><p className="muted">Rename or archive accounts here. Removing an account keeps its statements and transactions.</p></div>{accounts.length>0&&<label>Find an account<input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Name, institution, currency or suffix"/></label>}</div>
   {accountsReady&&!loading&&accounts.length>0&&<div className="record-filterbar"><div className="record-filters" role="group" aria-label="Account status">{(['all','active','archived'] as const).map(key=><button key={key} type="button" aria-pressed={accountFilter===key} onClick={()=>setAccountFilter(key)}>{key==='all'?'All accounts':key==='active'?'Active':'Archived'}</button>)}</div><span role="status" className="muted" style={{fontSize:13}}>{visible.length} of {accounts.length} shown</span></div>}
   {loading?<p role="status" className="muted">Loading accounts…</p>:!accountsReady?<div className="empty-state" role="status"><h3>Account list unavailable</h3><p className="muted">Accounts and plan capacity could not be verified. Retry before creating or managing accounts.</p></div>:accounts.length===0?<div className="empty-state"><h3>No accounts yet</h3><p className="muted">Create an account above, then open a statement to assign it.</p></div>:!visible.length?<div className="empty-state"><h3>No accounts match these filters</h3><button type="button" className="btn" onClick={()=>{setSearch('');setAccountFilter('all')}}>Clear filters</button></div>:<TableFrame label="Financial accounts" className="table-wrap"><table className="workspace-ledger-table mobile-card-table"><thead><tr><th scope="col">Account</th><th scope="col" style={{whiteSpace:'nowrap'}}>Type</th><th scope="col" style={{whiteSpace:'nowrap'}}>Currency</th><th scope="col" className="numeric" style={{whiteSpace:'nowrap'}}>Statements</th><th scope="col">Last source balance</th><th scope="col">FY coverage</th><th scope="col" style={{whiteSpace:'nowrap'}}>Status</th><th scope="col">Actions</th></tr></thead><tbody>{visible.map(a=><tr key={a.id}><td data-label="Account"><Link href={"/accounts/"+a.id}><strong>{a.name}</strong></Link><div className="muted" style={{fontSize:12}}>{a.institution||"Institution not set"}{a.last4?" · •••• "+a.last4:""}</div></td><td data-label="Type" style={{whiteSpace:'nowrap'}}>{labels[a.account_type]||a.account_type}</td><td data-label="Currency" style={{whiteSpace:'nowrap'}}>{a.currency}</td><td data-label="Statements" className="tabular-nums" style={{whiteSpace:'nowrap'}}>{a.statementCount}</td><td data-label="Last source balance" className="tabular-nums">{a.statementHealth?.balance!=null?formatCurrencyDisplay(a.statementHealth.balance,a.currency):'Unavailable'}{a.statementHealth?.balanceDate&&<div className="muted" style={{fontSize:12}}>{formatDate(a.statementHealth.balanceDate)}</div>}</td><td data-label="FY coverage">{a.statementHealth?<Link href={"/accounts/"+a.id} style={{color:"var(--color-orange)",fontWeight:600}}>{a.statementHealth.missingMonths.length===0?'No gaps through '+formatDate(a.statementHealth.through):a.statementHealth.missingMonths.length+' month(s) missing'}</Link>:'Unavailable'}{a.statementHealth&&a.statementHealth.unknownPeriods>0&&<div className="muted" style={{fontSize:12}}>{a.statementHealth.unknownPeriods} unknown period(s)</div>}</td><td data-label="Status" style={{whiteSpace:'nowrap'}}><span className={a.active?"workspace-pill green":"workspace-pill grey"}>{a.active?"Active":"Archived"}</span></td><td data-label="Action"><div className="row-actions">
 <Link className="btn small" href={"/accounts/"+a.id}>Overview</Link>
 <RowActions label={"Manage "+a.name}> {editing===a.id?<form onSubmit={e=>{e.preventDefault();void saveName(a)}} className="account-rename-form"><label>Account name<input autoFocus required minLength={1} maxLength={120} value={rename} onChange={e=>setRename(e.target.value)}/></label><button className="btn small" disabled={busy===a.id||!rename.trim()}>Save</button><button className="btn small" type="button" onClick={()=>setEditing("")}>Cancel</button></form>:<button type="button" className="btn small" disabled={busy===a.id} onClick={()=>{setEditing(a.id);setRename(a.name)}}>Rename</button>}
 <button type="button" className="btn small" disabled={busy===a.id} onClick={()=>void toggle(a)}>{busy===a.id?"Saving…":a.active?"Archive":"Restore"}</button>
 <ConfirmAction label="Delete" title={"Delete "+a.name+"?"} description="Only the financial account grouping is removed. Existing uploaded statements, transaction history and financial evidence remain stored and become unassigned. This action cannot be undone." confirmLabel="Delete account" disabled={busy===a.id} onConfirm={()=>removeAccount(a)}/>
</RowActions>
 </div></td></tr>)}</tbody></table></TableFrame>}
  </section></div>
 </div>;
}
