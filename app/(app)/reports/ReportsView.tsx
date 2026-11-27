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
 const currency=params.currency&&/^[A-Z]{3}$/.test(params.currency)?params.currency:undefined;
 const [{data:analytics,error:analyticsError},{count:documents,error:documentsError},{count:completed,error:completedError},{count:failed,error:failedError},{count:reviews,error:reviewsError},{count:duplicates,error:duplicatesError}]=await Promise.all([
  s.rpc("personal_analytics",{p_from:from||null,p_to:to||null,p_currency:currency||null}),
  s.from("documents").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId),
  s.from("documents").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("status","completed"),
  s.from("documents").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).in("status",["failed","awaiting_input"]),
  s.from("transactions").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("review_required",true),
  s.from("transactions").select("id",{count:"exact",head:true}).eq("workspace_id",workspaceId).eq("duplicate_candidate",true)
 ]);
 if(analyticsError||!analytics)return <main className="shell dashboard"><section className="analytics-empty"><h1>Report could not load.</h1><p>Try a shorter date range or reset the filters.</p><Link className="btn" href="/analytics?tab=reports">Reset report</Link></section></main>;
 const code=analytics.currency||"XXX";const money=(value:string|number)=>formatCurrencyDisplay(value,code);
 const sourceCounts=[{count:documents,error:documentsError},{count:completed,error:completedError},{count:failed,error:failedError},{count:reviews,error:reviewsError},{count:duplicates,error:duplicatesError}];
 const countsVerified=sourceCounts.every(item=>!item.error&&Number.isSafeInteger(item.count)&&item.count!==null&&item.count>=0);
 const verifiedCount=(count:number|null,error:unknown)=>error||!Number.isSafeInteger(count)||count===null||count<0?"—":count.toLocaleString("en-IN");
 return <main className="shell dashboard reports-page">
  <PageHeader iconKey="reports"><div><h1>Financial review report</h1><p className="muted">A workspace-wide summary of your processed transactions for review across all accounts. It is not an audited financial statement.</p></div><ExportControls/></PageHeader>
  <IndiaPeriodLinks path="/analytics" tab="reports" currency={analytics.currencies?.length?code:undefined}/>
  <FilterPanel active={Boolean(from||to||params.currency)}><form className="analytics-filters" action="/analytics" method="get"><input type="hidden" name="tab" value="reports"/><label>From<input type="date" name="from" defaultValue={from}/></label><label>To<input type="date" name="to" defaultValue={to}/></label><label>Currency<select name="currency" defaultValue={analytics.currencies?.length?code:""} disabled={!analytics.currencies?.length}>{!analytics.currencies?.length&&<option value="">No currencies yet</option>}{(analytics.currencies||[]).map((c:string)=><option key={c} value={c}>{c==="XXX"?"Unidentified currency":c}</option>)}</select></label><div><button className="btn primary">Run report</button><Link className="btn" href="/analytics?tab=reports">Reset</Link></div></form></FilterPanel>

  <nav className="record-filters report-jump-links" aria-label="Report sections"><a href="#report-cash-flow">Cash flow</a><a href="#report-source-quality">Source quality</a><a href="#report-counterparties">Counterparties</a></nav>
  <div className="report-scope-line"><span>Report period</span><strong>{from||to?`${from||'First record'} – ${to||'Today'}`:'All available records'}</strong><span>{code==='XXX'?'Unidentified currency':code}</span><span>Export controls have their own date range.</span></div>
  <section id="report-cash-flow" className="summary-strip report-summary" aria-label="Selected period cash flow">
   <div className="card"><div className="eyebrow">Net cash flow</div><div className="metric">{money(analytics.net_movement??analytics.net??0)}</div><p className="muted">{analytics.count} transactions in this report.</p></div>
   <div className="card"><div className="eyebrow">Money in</div><div className="metric">{money(analytics.inflow??analytics.income??0)}</div><p className="muted">{analytics.credits} credits, including transfers and other incoming movements.</p></div>
   <div className="card"><div className="eyebrow">Spending</div><div className="metric">{money(analytics.spending??0)}</div><p className="muted">Transfers, cash movement, investments and reversals excluded.</p></div>
  </section>

  <section id="report-source-quality" className="grid grid2 report-quality-grid" aria-label="Source quality and spending categories">
   <div className="card"><div className="section-head"><div><h2>Workspace source quality</h2><p className="muted">These counts cover the whole workspace. Review exceptions before relying on the selected-period report.</p></div></div>{!countsVerified&&<p className="status warn" role="alert">Some workspace-wide source counts could not be verified. Unavailable values are shown as a dash, not zero. Refresh to retry.</p>}<dl className="report-facts"><div><dt>Statements</dt><dd>{verifiedCount(documents,documentsError)}</dd></div><div><dt>Completed</dt><dd>{verifiedCount(completed,completedError)}</dd></div><div><dt>Failed / awaiting input</dt><dd>{verifiedCount(failed,failedError)}</dd></div><div><dt>Transactions requiring review</dt><dd>{verifiedCount(reviews,reviewsError)}</dd></div><div><dt>Duplicate candidates</dt><dd>{verifiedCount(duplicates,duplicatesError)}</dd></div></dl><div className="report-drilldowns"><Link href="/transactions?tab=statements">Open statements</Link><Link href="/transactions">Review transactions</Link></div></div>
   <div className="card"><h2>Top spending categories</h2>{(analytics.categories||[]).length?<ol className="report-ranking">{analytics.categories.slice(0,8).map((item:{name:string;amount:string;count:number},index:number)=><li key={item.name}><span>{index+1}</span><strong>{item.name}</strong><b>{money(item.amount)}</b></li>)}</ol>:<p className="muted">No categorized spending in this period.</p>}</div>
  </section>

  <section id="report-counterparties" className="card section-space"><h2>Top spending counterparties</h2>{(analytics.merchants||[]).length?<TableFrame label="Reports" className="table-wrap"><table className="mobile-card-table reports-counterparty-table"><thead><tr><th scope="col">Counterparty / evidence label</th><th scope="col" className="numeric">Transactions</th><th scope="col" className="numeric">Spending</th></tr></thead><tbody>{analytics.merchants.slice(0,20).map((item:{name:string;amount:string;count:number})=><tr key={item.name}><td data-label="Counterparty">{item.name}</td><td data-label="Transactions">{item.count}</td><td data-label="Spending">{money(item.amount)}</td></tr>)}</tbody></table></TableFrame>:<p className="muted">No spending counterparties in this period.</p>}</section>
 </main>;
}

