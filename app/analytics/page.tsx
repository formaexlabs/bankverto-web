import type {CSSProperties} from 'react';
import AppNav from '../components/AppNav';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';

type Ranking={name:string;amount:string;count:number};
type Month={key:string;label:string;income:string;expense:string;count:number};

const barStyle=(value:number|string,max:number|string)=>({'--bar-scale':max?Math.max(.02,Number(value)/Number(max)):0} as CSSProperties);

export default async function Analytics({searchParams}:{searchParams:Promise<{from?:string;to?:string;currency?:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className='shell'><AppNav/><div className='card' style={{marginTop:48}}><h1>Workspace unavailable</h1><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;

 const params=await searchParams;
 const from=params.from&&/^\d{4}-\d{2}-\d{2}$/.test(params.from)?params.from:'';
 const to=params.to&&/^\d{4}-\d{2}-\d{2}$/.test(params.to)?params.to:'';
 const {data,error}=await supabase.rpc('personal_analytics',{p_from:from||null,p_to:to||null,p_currency:params.currency||null});
 if(error||!data)return <main className='shell dashboard'><AppNav/><section className='analytics-empty'><h1>Analytics could not load.</h1><p>Check your date range, then try again.</p><Link className='btn' href='/analytics'>Reset filters</Link></section></main>;
 const {income,expenses,net,currency,currencies,count,credits,debits}=data;
 const money=(value:string|number)=>currency==='XXX'?`${new Intl.NumberFormat('en',{maximumFractionDigits:3}).format(value as number)} (currency unknown)`:new Intl.NumberFormat('en',{style:'currency',currency,maximumFractionDigits:3}).format(value as number);
 const merchants=data.merchants as Ranking[],categoryList=data.categories as Ranking[];
 const months=(data.months as Month[]).map(m=>({...m,label:new Intl.DateTimeFormat('en',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(`${m.key}-01T00:00:00Z`))}));
 const monthMax=Math.max(0,...months.flatMap(m=>[Number(m.income),Number(m.expense)]));
 const merchantMax=merchants[0]?.amount||0,categoryMax=categoryList[0]?.amount||0;
 const dateLabel=from||to?`${from||'First record'} – ${to||'Today'}`:'All available records';

 return <main className='shell dashboard analytics-page'>
  <AppNav/>
  <div className='topline analytics-heading'><div><div className='eyebrow'>Personal finance</div><h1>Your cash flow.</h1><p className='muted'>{dateLabel} · {count.toLocaleString('en')} transactions</p></div></div>
  <form className='analytics-filters' method='get'><label>From<input type='date' name='from' defaultValue={from}/></label><label>To<input type='date' name='to' defaultValue={to}/></label><label>Currency<select name="currency" defaultValue={currency}>{(currencies as string[]).map(c=><option key={c} value={c}>{c==='XXX'?'Unidentified currency':c}</option>)}</select></label><div><button className='btn primary' type='submit'>Apply range</button><Link className='btn' href='/analytics'>Reset</Link></div></form>

  {!count?<section className='analytics-empty'><h2>No transactions in this range.</h2><p>Choose a wider date range or upload a statement to build your financial view.</p><Link className='btn primary' href='/upload'>Upload statement</Link></section>:<>
   <section className='analytics-summary' aria-label='Cash flow summary'>
    <div className='analytics-net'><span>Net cash flow</span><strong className={Number(net)<0?'negative':''}>{money(net)}</strong><p>{Number(net)>=0?'More money entered than left this range.':'Outflow exceeded income in this range.'}</p></div>
    <dl><div><dt>Income</dt><dd>{money(income)}</dd><small>{credits} credits</small></div><div><dt>Expenses</dt><dd>{money(expenses)}</dd><small>{debits} debits</small></div></dl>
   </section>

   <section className='analytics-flow' aria-labelledby='cash-flow-title'>
    <div className='analytics-section-title'><div><h2 id='cash-flow-title'>Monthly movement</h2><p>Income and expenses in the selected currency. Currencies are never added together.</p></div><div className='chart-legend'><span className='income-key'>Income</span><span className='expense-key'>Expenses</span></div></div>
    {months.length?<div className='cashflow-chart'>{months.map(month=><div className='cashflow-month' key={month.key} aria-label={`${month.label}: income ${money(month.income)}, expenses ${money(month.expense)}`}><div className='cashflow-bars' style={{'--income':`${monthMax?Math.max(2,(Number(month.income)/monthMax)*100):0}%`,'--expense':`${monthMax?Math.max(2,(Number(month.expense)/monthMax)*100):0}%`} as CSSProperties}><i className='income-bar' title={`Income ${money(month.income)}`}/><i className='expense-bar' title={`Expenses ${money(month.expense)}`}/></div><strong>{month.label}</strong><small>{month.count} tx</small></div>)}</div>:<p className='muted'>Monthly data will appear after transactions are processed.</p>}
   </section>

   <section className='analytics-rankings'>
    <div className='ranking-panel'><div className='analytics-section-title'><div><h2>Where money went</h2><p>Counterparties, card accounts, ATM locations, and other evidence are kept distinct.</p></div></div>{merchants.length?<ol>{merchants.map((merchant,index)=><li key={merchant.name} style={barStyle(merchant.amount,merchantMax)}><span className='rank'>{String(index+1).padStart(2,'0')}</span><div><strong>{merchant.name}</strong><small>{merchant.count} transaction{merchant.count===1?'':'s'}</small><i aria-hidden='true'/></div><b>{money(merchant.amount)}</b></li>)}</ol>:<p className='muted'>No debit transactions in this range.</p>}</div>
    <div className='ranking-panel'><div className='analytics-section-title'><div><h2>Expense mix</h2><p>Category share of total outflow.</p></div></div>{categoryList.length?<ol>{categoryList.map((category,index)=><li key={category.name} style={barStyle(category.amount,categoryMax)}><span className='rank'>{String(index+1).padStart(2,'0')}</span><div><strong>{category.name}</strong><small>{expenses?Math.round(Number(category.amount)/Number(expenses)*100):0}% of expenses · {category.count} tx</small><i aria-hidden='true'/></div><b>{money(category.amount)}</b></li>)}</ol>:<p className='muted'>No categorized expenses in this range.</p>}</div>
   </section>
  </>}
 </main>;
}
