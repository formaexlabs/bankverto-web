'use client';
import PageHeader from '@/app/components/PageHeader';
import ConfirmAction from '@/app/components/ConfirmAction';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {useParams,useRouter} from 'next/navigation';
import {formatDate} from '@/lib/display-date';
import type {AccountStatementHealth} from '@/lib/account-statement-health';
import {formatTransactionDecimal} from '@/lib/decimal-format';
type Account={id:string;name:string;institution:string|null;currency:string;last4:string|null;active:boolean;account_type:string};
type CurrencyTotal={currency:string;moneyIn:string;moneyOut:string;count:number};
type Month=CurrencyTotal&{month:string};
type Tx={id:string;date:string;name:string;direction:'credit'|'debit';amount:string;currency:string};
type Analytics={statementCount:number;transactionCount:number;currencyTotals:CurrencyTotal[];firstDate:string|null;lastDate:string|null;monthly:Month[];recent:Tx[]};
const money=(n:string,currency:string)=>currency+' '+formatTransactionDecimal(n||'0',currency);
const FY_MONTHS=['Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar'];
function netFlow(moneyIn:string,moneyOut:string){
 const parse=(v:string)=>{const m=/^(-?)(\d+)(?:\.(\d{1,4}))?/.exec(String(v||'0').trim());if(!m)return BigInt(0);const n=BigInt(m[2])*BigInt(10000)+BigInt((m[3]||'').padEnd(4,'0'));return m[1]==='-'?-n:n;};
 const diff=parse(moneyIn)-parse(moneyOut);
 const abs=diff<BigInt(0)?-diff:diff;
 const frac=String(abs%BigInt(10000)).padStart(4,'0').replace(/0+$/,'');
 return (diff<BigInt(0)?'-':'')+String(abs/BigInt(10000))+(frac?'.'+frac:'');
}
export default function AccountOverview(){
 const {id}=useParams<{id:string}>(),router=useRouter();
 const [health,setHealth]=useState<AccountStatementHealth|null>(null);
 const [account,setAccount]=useState<Account|null>(null),[analytics,setAnalytics]=useState<Analytics|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;fetch('/api/accounts/'+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(15000)}).then(async r=>{const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Account unavailable');if(!Array.isArray(v.analytics?.currencyTotals))throw Error('Account analytics are temporarily unavailable. Please refresh shortly.');if(active){setAccount(v.account);setAnalytics(v.analytics);setHealth(v.statementHealth??null)}}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Account unavailable')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[id]);
 async function remove(){
  if(busy)return false;setBusy(true);setError('');
  try{const r=await fetch('/api/accounts/'+encodeURIComponent(id),{method:'DELETE'});const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Delete failed');router.replace('/accounts');router.refresh();return true;}catch(e){setError(e instanceof Error?e.message:'Account could not be deleted');return false}finally{setBusy(false)}
 }
 const missingSet=new Set(health?.missingMonths??[]);
 return <main className="shell dashboard account-detail-page" style={{maxWidth:1200,margin:'0 auto'}}><PageHeader iconKey="accounts"><div><h1>{account?.name||'Account overview'}</h1><p className="muted">{account?.institution||'Financial account'}{account?.last4?' · •••• '+account.last4:''}{account?' · '+account.currency:''}</p></div><div className="section-actions"><Link className="btn" href="/accounts">All accounts</Link>{account&&<ConfirmAction label="Delete account" title={'Delete '+account.name+'?'} description="This removes only the account grouping. Every uploaded statement and extracted transaction will be preserved, but its account assignment will be cleared. This cannot be undone." confirmLabel="Delete account" busy={busy} onConfirm={remove}/>}</div></PageHeader>
 {error&&<p className="status warn" role="alert">{error}</p>}
 {loading?<p role="status">Loading account overview…</p>:!analytics?<div className="empty-state" role="status"><h2>Account details could not load</h2><p>Open your account list and select this account again.</p><Link className="btn" href="/accounts">Back to accounts</Link></div>:<>
  <section className="card section-space" aria-labelledby="statement-health-title"><div className="section-head"><div><h2 id="statement-health-title">Statement coverage and closing balances</h2><p className="muted">Dated statement labels and verified running balances.</p></div><Link className="btn" href={"/upload?"+new URLSearchParams({accountId:id})}>Upload statement</Link></div>
   {health?<><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(240px,100%),1fr))',gap:16,marginBottom:14}}><div><span className="eyebrow">Latest closing balance</span><h3 className="tabular-nums">{health.balance!==null?money(health.balance,account!.currency):'Unavailable'}</h3><p className="muted">{health.balanceDate?'Latest period ends '+formatDate(health.balanceDate):'No dated statement label yet'}</p></div><div><span className="eyebrow">FY {health.year}–{health.year+1}</span><h3 className="tabular-nums">{health.missingMonths.length===0?'All months covered':`${health.missingMonths.length} months without full coverage`}</h3><p className="muted">Through {formatDate(health.through)}.</p></div></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(64px,1fr))',gap:6,margin:'10px 0 12px'}} aria-label="Monthly FY coverage">{FY_MONTHS.map((label,idx)=>{const d=new Date(Date.UTC(health.year,3+idx,1));const ym=d.toISOString().slice(0,7);const end=new Date(Date.UTC(health.year,4+idx,0)).toISOString().slice(0,10);const future=end>health.through;const missing=missingSet.has(ym);return <div key={ym} style={{padding:'6px 8px',borderRadius:8,textAlign:'center',fontSize:12,fontWeight:600,border:'1px solid var(--border, #e2e8f0)',background:future?'transparent':missing?'rgba(234,88,12,0.1)':'rgba(22,163,74,0.1)',color:future?'var(--muted, #64748b)':missing?'var(--color-orange, #ea580c)':'#15803d'}}>{label}</div>;})}</div>
   {health.unknownPeriods>0&&<p className="status warn">{health.unknownPeriods} statement(s) have an unknown period; review their dates in Statements.</p>}
   {health.history.length>0&&<details><summary>View dated balance history</summary><div className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Statement end</th><th scope="col" className="numeric">Closing balance</th></tr></thead><tbody>{[...health.history].reverse().map(row=><tr key={row.date}><td data-label="Statement end" className="tabular-nums">{formatDate(row.date)}</td><td data-label="Closing balance" className="numeric tabular-nums">{money(row.balance,account!.currency)}</td></tr>)}</tbody></table></div></details>}</>:<p role="status" className="muted">Statement coverage could not be verified. Refresh to retry.</p>}
  </section>
  <section className="section-space" aria-label="Account activity summary" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(220px,100%),1fr))',gap:16}}>
   <div className="card"><span className="eyebrow">Money in</span>{analytics.currencyTotals.length?analytics.currencyTotals.map(t=><h2 key={t.currency} className="tabular-nums">{money(t.moneyIn,t.currency)}</h2>):<h2>No activity</h2>}<p className="muted">From linked statement transactions, by source currency</p></div>
   <div className="card"><span className="eyebrow">Money out</span>{analytics.currencyTotals.length?analytics.currencyTotals.map(t=><h2 key={t.currency} className="tabular-nums">{money(t.moneyOut,t.currency)}</h2>):<h2>No activity</h2>}<p className="muted">All debits, including transfers, by source currency</p></div>
   <div className="card"><span className="eyebrow">Net cashflow</span>{analytics.currencyTotals.length?analytics.currencyTotals.map(t=><h2 key={t.currency} className="tabular-nums">{money(netFlow(t.moneyIn,t.moneyOut),t.currency)}</h2>):<h2>No activity</h2>}<p className="muted">Money in minus money out, by source currency</p></div>
   <div className="card"><span className="eyebrow">Coverage</span><h2 className="tabular-nums">{analytics.transactionCount} {analytics.transactionCount===1?'transaction':'transactions'}</h2><p className="muted">{analytics.statementCount} linked {analytics.statementCount===1?'statement':'statements'}</p></div>
  </section>
  <p className="muted">Source currencies stay separate; no currency conversion is applied. XXX means currency unknown.</p>
  <section className="card section-space"><div className="section-head"><div><h2>Monthly account activity</h2><p className="muted">Cash inflows and outflows across the last 12 months with recorded transactions. Not an account balance or spending-only figure.</p></div></div>
   {!analytics.monthly.length?<div className="empty-state"><h3>No account activity yet</h3><p>Assign processed statements to this account to see analytics.</p></div>:<div className="table-wrap"><table className="mobile-card-table"><thead><tr><th>Month</th><th>Currency</th><th className="numeric">Money in</th><th className="numeric">Money out</th><th className="numeric">Transactions</th></tr></thead><tbody>{analytics.monthly.map(m=><tr key={m.month+':'+m.currency}><td data-label="Month" className="tabular-nums">{m.month}</td><td data-label="Currency">{m.currency}</td><td data-label="Money in" className="numeric tabular-nums">{money(m.moneyIn,m.currency)}</td><td data-label="Money out" className="numeric tabular-nums">{money(m.moneyOut,m.currency)}</td><td data-label="Transactions" className="numeric tabular-nums">{m.count}</td></tr>)}</tbody></table></div>}
  </section>
  <section className="card section-space"><div className="section-head"><div><h2>Recent transactions</h2><p className="muted">Only transactions in statements assigned to this account.</p></div><Link href="/transactions" className="btn small">Full transaction ledger</Link></div>
   {!analytics.recent.length?<p className="muted">No linked statement transactions.</p>:<div className="table-wrap"><table className="mobile-card-table"><thead><tr><th>Date</th><th>Description</th><th>Direction</th><th className="numeric">Amount</th></tr></thead><tbody>{analytics.recent.map(t=><tr key={t.id}><td data-label="Date" className="tabular-nums">{formatDate(t.date)}</td><td data-label="Description">{t.name}</td><td data-label="Direction">{t.direction==='credit'?'In':'Out'}</td><td data-label="Amount" className="numeric tabular-nums">{money(t.amount,t.currency)}</td></tr>)}</tbody></table></div>}
  </section>
 </>}</main>;
}
