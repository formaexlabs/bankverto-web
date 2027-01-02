import FilterPanel from '@/app/components/FilterPanel';
import {filterRangeError} from '@/lib/transaction-filters';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import IndiaPeriodLinks from '@/app/components/IndiaPeriodLinks';
import Link from "next/link";
import {PersonalReportAccess} from "../../components/AccessPanel";
import ExportControls from "../../components/ExportControls";
import {createClient} from "@/lib/supabase/server";
import {formatCurrencyDisplay} from "@/lib/decimal-format";
import {loadPersonalReport} from '@/lib/personal-report';
import ReportActions from './ReportActions';
import styles from './ReportPrint.module.css';

type Search={tab?:string;from?:string;to?:string;currency?:string};

export default async function ReportsPage({searchParams}:{searchParams:Promise<Search>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspaceId}=await s.rpc("ensure_personal_workspace");
 if(!workspaceId)return <main className="shell dashboard reports-page"><section className="card"><h1>Workspace unavailable</h1><Link className="btn" href="/workspaces?choose=1">View workspaces</Link></section></main>;
 const {data:allowed}=await s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:"advanced_reports"});
 if(allowed!==true)return <main className="shell dashboard reports-page"><PageHeader iconKey="reports"><div><h1>Reports</h1><p className="muted">Cash flow, spending and source quality for a period you choose.</p></div></PageHeader><PersonalReportAccess/></main>;

 const params=await searchParams;const from=params.from||"",to=params.to||"";
 const rangeError=filterRangeError({from,to,min:'',max:''});
 if(rangeError)return <main className="shell dashboard"><section className="analytics-empty"><h1>Check your date range</h1><p role="alert">{rangeError}</p><Link className="btn" href="/analytics?tab=reports">Reset report</Link></section></main>;
 const currency=params.currency||null;
 if(currency&&!/^[A-Z]{3}$/.test(currency))return <main className="shell"><h1>Check your currency</h1><Link href="/analytics?tab=reports">Reset report</Link></main>;
 const [report,exportAccess]=await Promise.all([loadPersonalReport(s,user.id,workspaceId,{from,to,currency}),s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:'xlsx_export'})]);
 if(!report)return <main className="shell dashboard"><section className="analytics-empty"><h1>Report could not load.</h1><p>Try a shorter date range or reset the filters.</p><Link className="btn" href="/analytics?tab=reports">Reset report</Link></section></main>;
 const {analytics,sourceCounts,sections}=report;
 const code=analytics.currency;const money=(value:string|number)=>formatCurrencyDisplay(value,code);
 const countsVerified=sourceCounts.every(item=>item!==null);
 const verifiedCount=(value:number|null)=>value===null?"—":value.toLocaleString("en-IN");
 return <main className={"shell dashboard reports-page "+styles.report}>
  <PageHeader iconKey="reports"><div><h1>Financial review report</h1><p className="muted">A workspace-wide summary of your processed transactions for review across all accounts. It is not an audited financial statement.</p></div><div className="section-actions"><ReportActions key={from+":"+to+":"+code} from={from} to={to} currency={code} excel={!exportAccess.error&&exportAccess.data===true}/><ExportControls/></div></PageHeader>
  <IndiaPeriodLinks path="/analytics" tab="reports" currency={analytics.currencies?.length?code:undefined}/>
  <FilterPanel active={Boolean(from||to||params.currency)}><form className="analytics-filters" action="/analytics" method="get"><input type="hidden" name="tab" value="reports"/><label>From<input type="date" name="from" defaultValue={from}/></label><label>To<input type="date" name="to" defaultValue={to}/></label><label>Currency<select name="currency" defaultValue={analytics.currencies?.length?code:""} disabled={!analytics.currencies?.length}>{!analytics.currencies?.length&&<option value="">No currencies yet</option>}{(analytics.currencies||[]).map((c:string)=><option key={c} value={c}>{c==="XXX"?"Unidentified currency":c}</option>)}</select></label><div><button className="btn primary">Run report</button><Link className="btn" href="/analytics?tab=reports">Reset</Link></div></form></FilterPanel>

  <nav className="record-filters report-jump-links" aria-label="Report sections"><a href="#report-cash-flow">Cash flow</a><a href="#report-source-quality">Source quality</a><a href="#report-counterparties">Counterparties</a><a href="#report-planning">Planning &amp; accounts</a></nav>
  <div className="report-scope-line"><span>Report period</span><strong>{from||to?`${from||'First record'} – ${to||'Last record'}`:'All available records'}</strong><span>{code==='XXX'?'Unidentified currency':code}</span><span>Export controls have their own date range. The Excel report uses this report scope.</span></div>
  <section id="report-cash-flow" className="summary-strip report-summary" aria-label="Selected period cash flow">
   <div className="card"><div className="eyebrow">Net cash flow</div><div className="metric">{money(analytics.net_movement)}</div><p className="muted">{analytics.count} transactions in this report.</p></div>
   <div className="card"><div className="eyebrow">Money in</div><div className="metric">{money(analytics.inflow)}</div><p className="muted">{analytics.credits} credits, including transfers and other incoming movements. Money out: {money(analytics.outflow)}.</p></div>
   <div className="card"><div className="eyebrow">Spending</div><div className="metric">{money(analytics.spending)}</div><p className="muted">Transfers, cash movement, investments and reversals excluded.</p></div>
  </section>

  <section id="report-source-quality" className="grid grid2 report-quality-grid" aria-label="Source quality and spending categories">
   <div className="card"><div className="section-head"><div><h2>Workspace source quality</h2><p className="muted">These counts cover the whole workspace. Review exceptions before relying on the selected-period report.</p></div></div>{!countsVerified&&<p className="status warn" role="alert">Some workspace-wide source counts could not be verified. Unavailable values are shown as a dash, not zero. Refresh to retry.</p>}<dl className="report-facts"><div><dt>Statements</dt><dd>{verifiedCount(sourceCounts[0])}</dd></div><div><dt>Completed</dt><dd>{verifiedCount(sourceCounts[1])}</dd></div><div><dt>Failed / awaiting input</dt><dd>{verifiedCount(sourceCounts[2])}</dd></div><div><dt>Transactions requiring review</dt><dd>{verifiedCount(sourceCounts[3])}</dd></div><div><dt>Duplicate candidates</dt><dd>{verifiedCount(sourceCounts[4])}</dd></div></dl><div className="report-drilldowns"><Link href="/transactions?tab=statements">Open statements</Link><Link href="/transactions">Review transactions</Link></div></div>
   <div className="card"><h2>Top spending categories</h2>{(analytics.categories||[]).length?<ol className="report-ranking">{analytics.categories.slice(0,8).map((item:{name:string;amount:string;count:number},index:number)=><li key={item.name}><span>{index+1}</span><strong>{item.name}</strong><b>{money(item.amount)}</b></li>)}</ol>:<p className="muted">No categorized spending in this period.</p>}</div>
  </section>

  <section id="report-counterparties" className="card section-space"><h2>Top spending counterparties</h2>{(analytics.merchants||[]).length?<TableFrame label="Reports" className="table-wrap"><table className="mobile-card-table reports-counterparty-table"><thead><tr><th scope="col">Counterparty / evidence label</th><th scope="col" className="numeric">Transactions</th><th scope="col" className="numeric">Spending</th></tr></thead><tbody>{analytics.merchants.slice(0,20).map((item:{name:string;amount:string;count:number})=><tr key={item.name}><td data-label="Counterparty">{item.name}</td><td data-label="Transactions">{item.count}</td><td data-label="Spending">{money(item.amount)}</td></tr>)}</tbody></table></TableFrame>:<p className="muted">No spending counterparties in this period.</p>}</section>
   <div id="report-planning">
   {sections.filter(section=>!(section.name==='Budgets'&&(!section.rows.length||section.status!=='available'))).map(section=><section key={section.name} className="card section-space"><div className="section-head"><div><h2>{section.name}</h2><p className="muted">{section.note}</p></div></div>
    {section.status==='plan'?<p className="muted">Not included in your current plan.</p>:section.status==='unavailable'?<p role="status" className="status warn">This section is unavailable. Missing data is not treated as zero.</p>:!section.rows.length?<p className="muted">No records for this section.</p>:<TableFrame label={section.name} className="table-wrap"><table className="mobile-card-table"><thead><tr>{section.headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{section.rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={section.headers[j]} data-label={section.headers[j]}>{v===''?'—':v}</td>)}</tr>)}</tbody></table></TableFrame>}
   </section>)}
  </div>
 </main>;
}

