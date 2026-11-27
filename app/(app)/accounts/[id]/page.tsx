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
export default function AccountOverview(){
 const {id}=useParams<{id:string}>(),router=useRouter();
 const [health,setHealth]=useState<AccountStatementHealth|null>(null);
 const [account,setAccount]=useState<Account|null>(null),[analytics,setAnalytics]=useState<Analytics|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;fetch('/api/accounts/'+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(15000)}).then(async r=>{const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Account unavailable');if(!Array.isArray(v.analytics?.currencyTotals))throw Error('Account analytics are temporarily unavailable. Please refresh shortly.');if(active){setAccount(v.account);setAnalytics(v.analytics);setHealth(v.statementHealth??null)}}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Account unavailable')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[id]);
 async function remove(){
  if(busy)return false;setBusy(true);setError('');
  try{const r=await fetch('/api/accounts/'+encodeURIComponent(id),{method:'DELETE'});const v=await r.json().catch(()=>({}));if(!r.ok)throw Error(v.error||'Delete failed');router.replace('/accounts');router.refresh();return true;}catch(e){setError(e instanceof Error?e.message:'Account could not be deleted');return false}finally{setBusy(false)}
 }
 return <main className="shell dashboard account-detail-page"><PageHeader iconKey="accounts"><div><h1>{account?.name||'Account overview'}</h1><p className="muted">{account?.institution||'Financial account'}{account?.last4?' · •••• '+account.last4:''}{account?' · '+account.currency:''}</p></div><div className="section-actions"><Link className="btn" href="/accounts">All accounts</Link>{account&&<ConfirmAction label="Delete account" title={'Delete '+account.name+'?'} description="This removes only the account grouping. Every uploaded statement and extracted transaction will be preserved, but its account assignment will be cleared. This cannot be undone." confirmLabel="Delete account" busy={busy} onConfirm={remove}/>}</div></PageHeader>
 {error&&<p className="status warn" role="alert">{error}</p>}
 {loading?<p role="status">Loading account overview…</p>:!analytics?<div className="empty-state" role="status"><h2>Account details could not load</h2><p>Open your account list and select this account again.</p><Link className="btn" href="/accounts">Back to accounts</Link></div>:<>
  <section className="card section-space" aria-labelledby="statement-health-title"><div className="section-head"><div><h2 id="statement-health-title">Statement coverage and closing balances</h2><p className="muted">Dated statement labels, not live bank balances or calculated opening/closing values.</p></div><Link className="btn" href={"/upload?"+new URLSearchParams({accountId:id})}>Upload statement</Link></div>
   {health?<><div className="summary-strip"><div><span className="eyebrow">Latest closing balance</span><h3>{health.balance!==null?money(health.balance,account!.currency):'Unavailable'}</h3><p className="muted">{health.balanceDate?'Latest period ends '+formatDate(health.balanceDate):'No dated statement label yet'}</p></div><div><span className="eyebrow">FY {health.year}–{health.year+1}</span><h3>{health.missingMonths.length} months without full coverage</h3><p className="muted">Through {formatDate(health.through)}. Only labelled or confirmed periods count.</p></div></div>
   {health.missingMonths.length>0&&<p>Missing or partial months: {health.missingMonths.join(', ')}.</p>}{health.unknownPeriods>0&&<p className="status warn">{health.unknownPeriods} statement(s) have an unknown period; review their dates in Statements.</p>}
   {health.history.length>0&&<details><summary>View dated balance history</summary><div className="table-wrap"><table><thead><tr><th scope="col">Statement end</th><th scope="col">Closing balance</th></tr></thead><tbody>{[...health.history].reverse().map(row=><tr key={row.date}><td>{formatDate(row.date)}</td><td>{money(row.balance,account!.currency)}</td></tr>)}</tbody></table></div></details>}</>:<p role="status" className="muted">Statement coverage could not be verified. Refresh to retry.</p>}
  </section>
  <section className="summary-strip section-space" aria-label="Account activity summary">
   <div className="card"><span className="eyebrow">Money in</span>{analytics.currencyTotals.length?analytics.currencyTotals.map(t=><h2 key={t.currency}>{money(t.moneyIn,t.currency)}</h2>):<h2>No activity</h2>}<p className="muted">From linked statement transactions, by source currency</p></div>
   <div className="card"><span className="eyebrow">Money out</span>{analytics.currencyTotals.length?analytics.currencyTotals.map(t=><h2 key={t.currency}>{money(t.moneyOut,t.currency)}</h2>):<h2>No activity</h2>}<p className="muted">All debits, including transfers, by source currency</p></div>
   <div className="card"><span className="eyebrow">Coverage</span><h2>{analytics.transactionCount} {analytics.transactionCount===1?'transaction':'transactions'}</h2><p className="muted">{analytics.statementCount} linked {analytics.statementCount===1?'statement':'statements'}</p></div>
  </section>
  <p className="muted">Source currencies stay separate; no currency conversion is applied. XXX means currency unknown.</p>
  <section className="card section-space"><div className="section-head"><div><h2>Monthly account activity</h2><p className="muted">Cash inflows and outflows across the last 12 months with recorded transactions. Not an account balance or spending-only figure.</p></div></div>
   {!analytics.monthly.length?<div className="empty-state"><h3>No account activity yet</h3><p>Assign processed statements to this account to see analytics.</p></div>:<div className="table-wrap"><table className="mobile-card-table"><thead><tr><th>Month</th><th>Currency</th><th className="numeric">Money in</th><th className="numeric">Money out</th><th className="numeric">Transactions</th></tr></thead><tbody>{analytics.monthly.map(m=><tr key={m.month+':'+m.currency}><td data-label="Month">{m.month}</td><td data-label="Currency">{m.currency}</td><td data-label="Money in">{money(m.moneyIn,m.currency)}</td><td data-label="Money out">{money(m.moneyOut,m.currency)}</td><td data-label="Transactions">{m.count}</td></tr>)}</tbody></table></div>}
  </section>
  <section className="card section-space"><div className="section-head"><div><h2>Recent transactions</h2><p className="muted">Only transactions in statements assigned to this account.</p></div><Link href="/transactions" className="btn small">Full transaction ledger</Link></div>
   {!analytics.recent.length?<p className="muted">No linked statement transactions.</p>:<div className="table-wrap"><table className="mobile-card-table"><thead><tr><th>Date</th><th>Description</th><th>Direction</th><th className="numeric">Amount</th></tr></thead><tbody>{analytics.recent.map(t=><tr key={t.id}><td data-label="Date">{formatDate(t.date)}</td><td data-label="Description">{t.name}</td><td data-label="Direction">{t.direction==='credit'?'In':'Out'}</td><td data-label="Amount">{money(t.amount,t.currency)}</td></tr>)}</tbody></table></div>}
  </section>
 </>}</main>;
}
