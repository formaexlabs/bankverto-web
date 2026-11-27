import FilterPanel from '@/app/components/FilterPanel';
import styles from '@/app/components/WorkspaceTasks.module.css';
import {filterRangeError} from '@/lib/transaction-filters';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import IndiaPeriodLinks from '@/app/components/IndiaPeriodLinks';
import type {CSSProperties} from 'react';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {formatCurrencyDisplay,sumDecimals} from '@/lib/decimal-format';
import AnalyticsAccountSelect,{type AnalyticsAccount} from './AnalyticsAccountSelect';

type Ranking={name:string;amount:string;count:number};
type Month={key:string;label:string;inflow:string;outflow:string;spending:string;count:number};
const barStyle=(value:number|string,max:number|string)=>({'--bar-scale':Number(max)>0?Math.max(0,Math.min(1,Number(value)/Number(max))):0} as CSSProperties);
const heightPct=(value:string,max:number)=>Number(value)>0&&max>0?`${(Number(value)/max)*100}%`:'0%';

export default async function Analytics({searchParams}:{searchParams:Promise<{from?:string;to?:string;currency?:string;accountId?:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className='shell'><div className='card' style={{marginTop:48}}><h1>Workspace unavailable</h1><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;
 const params=await searchParams;
 const from=params.from||'',to=params.to||'';
 const rangeError=filterRangeError({from,to,min:'',max:''});
 if(rangeError)return <main className='shell dashboard'><section className='analytics-empty'><h1>Check your date range</h1><p role='alert'>{rangeError}</p><Link className='btn' href='/analytics'>Reset filters</Link></section></main>;
 const accountId=params.accountId||'';
 if(accountId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId))return <main className='shell dashboard'><section className='analytics-empty'><h1>Account unavailable</h1><p>Choose one of your Personal accounts.</p><Link className='btn' href='/analytics'>Choose an account</Link></section></main>;
 const accountResult=await supabase.from('financial_accounts').select('id,name,active').eq('workspace_id',workspaceId).order('active',{ascending:false}).order('name');
 const accounts=(accountResult.data||[]) as AnalyticsAccount[];
 const selectedAccount=accounts.find(account=>account.id===accountId);
 if(accountResult.error||accountId&&!selectedAccount)return <main className='shell dashboard'><section className='analytics-empty'><h1>Account unavailable</h1><p>Your account list could not be verified. Retry or choose another account.</p><Link className='btn' href='/analytics'>Choose an account</Link></section></main>;
 const scopeHref=accountId?'/analytics?'+new URLSearchParams({accountId}):'/analytics';
 const analyticsArgs={p_from:from||null,p_to:to||null,p_currency:params.currency||null};
 const [{data,error},{data:canAccessReports}]=await Promise.all([accountId?supabase.rpc('personal_analytics_for_account',{...analyticsArgs,p_account_id:accountId}):supabase.rpc('personal_analytics',analyticsArgs),supabase.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:'advanced_reports'})]);
 if(error||!data)return <main className='shell dashboard'><section className='analytics-empty'><h1>Analytics could not load.</h1><p>Check your date range, then try again.</p><Link className='btn' href='/analytics'>Reset filters</Link></section></main>;

 const {currency,currencies,count,credits,debits}=data;
 const inflow=String(data.inflow??data.income??0);
 const outflow=String(data.outflow??data.expenses??0);
 const spending=String(data.spending??data.expenses??0);
 const netMovement=String(data.net_movement??data.net??0);
 const spendingCount=Number(data.spending_count??0);
 const advanced=Boolean(data.advanced_analytics);
 const historyMonths=Number(data.history_months??3);
 const annualizedSpending=data.annualized_spending==null?null:String(data.annualized_spending);
 const money=(value:string|number)=>formatCurrencyDisplay(value,currency);
 const merchants=(data.merchants||[]) as Ranking[];
 const categoryList=(data.categories||[]) as Ranking[];
 const months=((data.months||[]) as Omit<Month,'label'>[]).map(m=>({...m,label:new Intl.DateTimeFormat('en',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(`${m.key}-01T00:00:00Z`))}));
 const movementMax=Math.max(0,...months.flatMap(m=>[Number(m.inflow),Number(m.outflow)]));
 const chartCount=months.reduce((total,month)=>total+Number(month.count),0);
 const merchantMax=merchants[0]?.amount||0;
 const categoryMax=categoryList[0]?.amount||0;
 const dateLabel=from||to?`${from||'First record'} – ${to||'Today'}`:'All available records';
 const reportParams=new URLSearchParams();if(from)reportParams.set('from',from);if(to)reportParams.set('to',to);if(/^[A-Z]{3}$/.test(currency))reportParams.set('currency',currency);
 const reportHref='/reports'+(reportParams.size?'?'+reportParams.toString():'');

 return <main className={'shell dashboard analytics-page '+styles.planning}>
  
  <PageHeader iconKey="analytics" className={styles.header}><div><h1>Analytics</h1><p className='muted'>{selectedAccount?.name||'All accounts'} · {dateLabel} · {Number(count).toLocaleString('en-IN')} transactions</p></div>{canAccessReports===true&&<Link className='btn' href={reportHref}>{accountId?'Workspace financial report':'Financial report'}</Link>}</PageHeader>
  <section className={styles.scopePanel} aria-label="Reporting filters"><div className={styles.panelHead}><h2>Report scope</h2><span>Account · Dates · Currency</span></div><div className={styles.scopeBody}>
  <IndiaPeriodLinks path="/analytics" currency={currencies.length?currency:undefined} accountId={accountId||undefined}/>
  <FilterPanel active={Boolean(from||to||params.currency||accountId)}><form className='analytics-filters analytics-account-filters' method='get'>
   <AnalyticsAccountSelect accounts={accounts} accountId={accountId} from={from} to={to}/>
   <label>From<input type='date' name='from' defaultValue={from}/></label>
   <label>To<input type='date' name='to' defaultValue={to}/></label>
   <label>Currency<select name='currency' defaultValue={currencies.length?currency:''} disabled={!currencies.length}>{!currencies.length&&<option value=''>No currencies yet</option>}{(currencies as string[]).map(c=><option key={c} value={c}>{c==='XXX'?'Unidentified currency':c}</option>)}</select></label>
   <div><button className='btn primary' type='submit'>Apply range</button><Link className='btn' href={scopeHref}>Reset range</Link></div>
  </form></FilterPanel></div></section>
  {!count?<section className='analytics-empty'><h2>{selectedAccount?'No transactions for this account in this range.':'No transactions in this range.'}</h2><p>{selectedAccount?'Try a wider date range or assign processed statements to this account.':'Try a wider date range or upload a statement.'}</p><Link className='btn primary' href={selectedAccount?'/accounts/'+selectedAccount.id:'/upload'}>{selectedAccount?'View account':'Upload statement'}</Link></section>:<>
   <nav className='record-filters report-jump-links' aria-label='Analytics sections'><a href='#cash-flow-summary'>Cash flow</a><a href='#monthly-movement'>Monthly movement</a><a href='#spending-breakdown'>Spending breakdown</a></nav>
   <div className='report-scope-line'><span>Reporting scope</span><strong>{selectedAccount?.name||'All accounts'}</strong><span>{dateLabel}</span><span>{currency==='XXX'?'Unidentified currency':currency}</span></div>
   <section id='cash-flow-summary' className='analytics-bento' aria-label='Cash flow summary'>
    <article className='card analytics-stat analytics-stat-net'><span>Net account movement</span><strong className={Number(netMovement)<0?'negative':''}>{money(netMovement)}</strong><small>Money in minus all money out</small></article>
    <article className='card analytics-stat'><span>Money in</span><strong>{money(inflow)}</strong><small>{credits} credits</small></article>
    <article className='card analytics-stat'><span>Money out</span><strong>{money(outflow)}</strong><small>{debits} debits · includes transfers and cash movement</small></article>
    <article className='card analytics-stat'><span>Spending</span><strong>{money(spending)}</strong><small>{spendingCount} spending transactions · confirmed repayments excluded; linked refunds deducted</small></article>
   </section>

   {data.adjusted_income!=null&&<p className='analytics-adjustments'>Income after excluding confirmed transfers, repayments and linked refunds: <strong>{money(String(data.adjusted_income))}</strong>. Bank inflow and outflow above retain every source movement.</p>}
   {advanced&&annualizedSpending!==null&&<details className='analytics-estimates section-space'><summary>Spending estimate and history depth</summary><section className='summary-strip'>
    <article className='card'><div className='eyebrow'>Annualized spending</div><div className='metric'>{money(annualizedSpending)}</div><p className='muted'>This estimate uses spending in the selected period. It does not predict future spending.</p></article>
    <article className='card'><div className='eyebrow'>History depth</div><div className='metric'>{historyMonths}</div><p className='muted'>Months included in this comparison.</p></article>
   </section></details>}

   <section id='monthly-movement' className='analytics-flow' aria-labelledby='cash-flow-title'>
    <div className='analytics-section-title'>
     <div><h2 id='cash-flow-title'>{advanced?'Monthly movement':'Recent movement'}</h2><p>{advanced?'Up to eight most recent months with recorded transactions.':'Up to three most recent months with recorded transactions on Free.'}</p></div>
     <div className='chart-legend' aria-label='Chart legend'><span><i className='inflow-key'/>Money in</span><span><i className='outflow-key'/>Money out</span></div>
    </div>
    {months.length?<><p className='chart-coverage' id='chart-coverage'>Showing {months.length} month{months.length===1?'':'s'} · {chartCount.toLocaleString('en-IN')} of {Number(count).toLocaleString('en-IN')} transactions in this range ({currency}). The totals above cover the full range; this chart covers the months shown. Use the date filters to inspect an earlier period.</p><div className='cashflow-chart' aria-describedby='chart-coverage' style={{'--month-count':months.length} as CSSProperties}>{months.map(month=><div className='cashflow-month' key={month.key}>
     <div className='cashflow-bars' tabIndex={0} aria-label={`${month.label}: money in ${money(month.inflow)}, money out ${money(month.outflow)}`} style={{'--inflow':heightPct(month.inflow,movementMax),'--outflow':heightPct(month.outflow,movementMax)} as CSSProperties} title={`Money in ${money(month.inflow)} · Money out ${money(month.outflow)}`}>
      <i className='inflow-bar'/><i className='outflow-bar'/>
     </div>
     <strong>{month.label}</strong><small>{month.count} tx</small>
    </div>)}</div><details className='analytics-data-details'><summary>View exact monthly values</summary><TableFrame label="Chart data" className='table-wrap chart-values'><table className='mobile-card-table'><caption>Monthly chart values · {currency}</caption><thead><tr><th scope='col'>Month</th><th scope='col' className="numeric">Money in</th><th scope='col' className="numeric">Money out</th><th scope='col' className="numeric">Net movement</th><th scope='col' className="numeric">Transactions</th></tr></thead><tbody>{months.map(month=><tr key={month.key}><th scope='row'>{month.label}</th><td data-label='Money in'>{money(month.inflow)}</td><td data-label='Money out'>{money(month.outflow)}</td><td data-label='Net movement'>{money(sumDecimals([month.inflow,'-'+month.outflow]))}</td><td data-label='Transactions'>{Number(month.count).toLocaleString('en-IN')}</td></tr>)}</tbody></table></TableFrame></details></>:<p className='muted'>Monthly data will appear after transactions are processed.</p>}
   </section>

   <section id='spending-breakdown' className='analytics-rankings' aria-label='Spending breakdown'>
    <div className='ranking-panel'>
     <div className='analytics-section-title'><div><h2>Top spending counterparties</h2><p>{advanced?'Top 8 actual-spending counterparties.':'Top 3 actual-spending counterparties on Free.'} Transfers, cash withdrawals, investments and reversals are excluded.</p></div></div>
     {merchants.length?<ol>{merchants.map((merchant,index)=><li key={merchant.name} style={barStyle(merchant.amount,merchantMax)}>
      <span className='rank'>{index+1}</span><div><strong>{merchant.name}</strong><small>{merchant.count} transaction{merchant.count===1?'':'s'}</small><i aria-hidden='true'/></div><b>{money(merchant.amount)}</b>
     </li>)}</ol>:<p className='muted'>No spending transactions in this range.</p>}
    </div>
    <div className='ranking-panel'>
     <div className='analytics-section-title'><div><h2>Spending mix</h2><p>{advanced?'Top 8 category shares.':'Top 3 category shares on Free.'} Transfers and balance-sheet movements are excluded.</p></div></div>
     {categoryList.length?<ol>{categoryList.map((category,index)=><li key={category.name} style={barStyle(category.amount,categoryMax)}>
      <span className='rank'>{index+1}</span><div><strong>{category.name}</strong><small>{Number(spending)?Math.round(Number(category.amount)/Number(spending)*100):0}% of spending · {category.count} tx</small><i aria-hidden='true'/></div><b>{money(category.amount)}</b>
     </li>)}</ol>:<p className='muted'>No categorized spending in this range.</p>}
    </div>
   </section>
   {!advanced&&<section className='card section-space'>
    <div className='section-head'><div><h2>More history when you need it</h2><p className='muted'>Free includes core cash-flow totals plus the top 3 recent breakdowns. Plus expands this view to 8 months, top-8 rankings, annualized spending and historical comparisons.</p></div><Link className='btn primary' href='/billing/upgrade'>Upgrade</Link></div>
   </section>}

  </>}
 </main>;
}
