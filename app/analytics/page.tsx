import type {CSSProperties} from 'react';
import AppNav from '../components/AppNav';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';

type Tx={amount:number|string;direction:string;category_id:string|null;merchant_name:string|null;description:string|null;transaction_date:string};
type Month={key:string;label:string;income:number;expense:number;count:number};

const money=(value:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(value);
const merchantKey=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('en-IN').replace(/[^a-z0-9]+/g,' ').trim();
const barStyle=(value:number,max:number)=>({'--bar':`${max?Math.max(2,(value/max)*100):0}%`} as CSSProperties);

export default async function Analytics({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
 const {data:workspaceId}=await supabase.rpc('ensure_personal_workspace');
 if(!workspaceId)return <main className='shell'><AppNav/><div className='card' style={{marginTop:48}}><h1>Workspace unavailable</h1><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;

 const params=await searchParams;
 const from=params.from&&/^\d{4}-\d{2}-\d{2}$/.test(params.from)?params.from:'';
 const to=params.to&&/^\d{4}-\d{2}-\d{2}$/.test(params.to)?params.to:'';
 let query=supabase.from('transactions').select('amount,direction,category_id,merchant_name,description,transaction_date').eq('workspace_id',workspaceId).order('transaction_date',{ascending:true}).limit(10000);
 if(from)query=query.gte('transaction_date',from);
 if(to)query=query.lte('transaction_date',to);
 const {data:result,error}=await query;
 const tx=(result||[]) as Tx[];
 if(error)return <main className='shell dashboard'><AppNav/><div className='analytics-empty'><h1>Analytics could not load.</h1><p>Refresh the page to try again. Your transaction data has not been changed.</p></div></main>;

 const debit=tx.filter(row=>row.direction==='debit');
 const credit=tx.filter(row=>row.direction==='credit');
 const sum=(rows:Tx[])=>rows.reduce((total,row)=>total+Number(row.amount||0),0);
 const income=sum(credit),expenses=sum(debit),net=income-expenses;
 const catIds=[...new Set(debit.map(row=>row.category_id).filter(Boolean))] as string[];
 const {data:categoryRows}=catIds.length?await supabase.from('categories').select('id,name').in('id',catIds):{data:[]};
 const categoryNames=new Map((categoryRows||[]).map(row=>[row.id,row.name]));

 const categories=new Map<string,{name:string;amount:number;count:number}>();
 debit.forEach(row=>{const name=categoryNames.get(row.category_id||'')||'Uncategorized';const current=categories.get(name)||{name,amount:0,count:0};current.amount+=Number(row.amount||0);current.count+=1;categories.set(name,current)});
 const merchantGroups=new Map<string,{variants:Map<string,number>;amount:number;count:number}>();
 debit.forEach(row=>{const name=(row.merchant_name||row.description||'Unidentified transaction').trim();const key=merchantKey(name)||name;const current=merchantGroups.get(key)||{variants:new Map<string,number>(),amount:0,count:0};current.amount+=Number(row.amount||0);current.count+=1;current.variants.set(name,(current.variants.get(name)||0)+1);merchantGroups.set(key,current)});
 const merchants=[...merchantGroups.values()].map(group=>({name:[...group.variants.entries()].sort((a,b)=>b[1]-a[1]||a[0].length-b[0].length)[0][0],amount:group.amount,count:group.count})).sort((a,b)=>b.amount-a.amount).slice(0,8);
 const categoryList=[...categories.values()].sort((a,b)=>b.amount-a.amount).slice(0,8);

 const monthMap=new Map<string,Month>();
 tx.forEach(row=>{const key=row.transaction_date.slice(0,7);const date=new Date(`${key}-01T00:00:00Z`);const current=monthMap.get(key)||{key,label:new Intl.DateTimeFormat('en-IN',{month:'short',year:'2-digit',timeZone:'UTC'}).format(date),income:0,expense:0,count:0};current[row.direction==='credit'?'income':'expense']+=Number(row.amount||0);current.count+=1;monthMap.set(key,current)});
 const months=[...monthMap.values()].sort((a,b)=>a.key.localeCompare(b.key)).slice(-8);
 const monthMax=Math.max(0,...months.flatMap(month=>[month.income,month.expense]));
 const merchantMax=merchants[0]?.amount||0,categoryMax=categoryList[0]?.amount||0;
 const dateLabel=from||to?`${from||'First record'} – ${to||'Today'}`:'All available records';

 return <main className='shell dashboard analytics-page'>
  <AppNav/>
  <div className='topline analytics-heading'><div><div className='eyebrow'>Personal finance</div><h1>Cash flow, made legible.</h1><p className='muted'>{dateLabel} · {tx.length.toLocaleString('en-IN')} transactions</p></div></div>
  <form className='analytics-filters' method='get'><label>From<input type='date' name='from' defaultValue={from}/></label><label>To<input type='date' name='to' defaultValue={to}/></label><div><button className='btn primary' type='submit'>Apply range</button><Link className='btn' href='/analytics'>Reset</Link></div></form>

  {!tx.length?<section className='analytics-empty'><h2>No transactions in this range.</h2><p>Choose a wider date range or upload a statement to build your financial view.</p><Link className='btn primary' href='/upload'>Upload statement</Link></section>:<>
   <section className='analytics-summary' aria-label='Cash flow summary'>
    <div className='analytics-net'><span>Net cash flow</span><strong className={net<0?'negative':''}>{money(net)}</strong><p>{net>=0?'More money entered than left this range.':'Outflow exceeded income in this range.'}</p></div>
    <dl><div><dt>Income</dt><dd>{money(income)}</dd><small>{credit.length} credits</small></div><div><dt>Expenses</dt><dd>{money(expenses)}</dd><small>{debit.length} debits</small></div><div><dt>Average debit</dt><dd>{money(debit.length?expenses/debit.length:0)}</dd><small>per expense</small></div></dl>
   </section>

   <section className='analytics-flow' aria-labelledby='cash-flow-title'>
    <div className='analytics-section-title'><div><h2 id='cash-flow-title'>Monthly movement</h2><p>Exact income and expense totals from the selected records.</p></div><div className='chart-legend'><span className='income-key'>Income</span><span className='expense-key'>Expenses</span></div></div>
    {months.length?<div className='cashflow-chart'>{months.map(month=><div className='cashflow-month' key={month.key} aria-label={`${month.label}: income ${money(month.income)}, expenses ${money(month.expense)}`}><div className='cashflow-bars' style={{'--income':`${monthMax?Math.max(2,(month.income/monthMax)*100):0}%`,'--expense':`${monthMax?Math.max(2,(month.expense/monthMax)*100):0}%`} as CSSProperties}><i className='income-bar' title={`Income ${money(month.income)}`}/><i className='expense-bar' title={`Expenses ${money(month.expense)}`}/></div><strong>{month.label}</strong><small>{month.count} tx</small></div>)}</div>:<p className='muted'>Monthly data will appear after transactions are processed.</p>}
   </section>

   <section className='analytics-rankings'>
    <div className='ranking-panel'><div className='analytics-section-title'><div><h2>Where money went</h2><p>Counterparties, card accounts, ATM locations, and other evidence are kept distinct.</p></div></div>{merchants.length?<ol>{merchants.map((merchant,index)=><li key={merchantKey(merchant.name)} style={barStyle(merchant.amount,merchantMax)}><span className='rank'>{String(index+1).padStart(2,'0')}</span><div><strong>{merchant.name}</strong><small>{merchant.count} transaction{merchant.count===1?'':'s'}</small><i aria-hidden='true'/></div><b>{money(merchant.amount)}</b></li>)}</ol>:<p className='muted'>No debit transactions in this range.</p>}</div>
    <div className='ranking-panel'><div className='analytics-section-title'><div><h2>Expense mix</h2><p>Category share of total outflow.</p></div></div>{categoryList.length?<ol>{categoryList.map((category,index)=><li key={category.name} style={barStyle(category.amount,categoryMax)}><span className='rank'>{String(index+1).padStart(2,'0')}</span><div><strong>{category.name}</strong><small>{expenses?Math.round(category.amount/expenses*100):0}% of expenses · {category.count} tx</small><i aria-hidden='true'/></div><b>{money(category.amount)}</b></li>)}</ol>:<p className='muted'>No categorized expenses in this range.</p>}</div>
   </section>
  </>}
 </main>;
}
