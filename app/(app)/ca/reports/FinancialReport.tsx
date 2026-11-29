import Link from 'next/link';
import {cookies} from 'next/headers';
import PageHeader from '@/app/components/PageHeader';
import TableFrame from '@/app/components/TableFrame';
import {createClient} from '@/lib/supabase/server';
import {getCAFinancialReport,reportPeriod} from '@/lib/ca-financial-report';
import {formatCurrencyDisplay} from '@/lib/decimal-format';
import FeatureAccess from '@/app/components/FeatureAccess';
import {UUID} from '@/lib/workflow-context';

export default async function FinancialReport({query}:{query:{workspaceId?:string;clientId?:string;from?:string;to?:string;month?:string;currency?:string;detailPage?:string}}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="page"><Link href="/login">Sign in</Link></main>;
 const {data:memberships,error}=await s.rpc('get_user_ca_workspaces');
 const requested=query.workspaceId||(await cookies()).get('bankverto_ca_workspace')?.value;
 const member=(memberships||[]).find((w:{workspace_id:string;role:string})=>['owner','admin'].includes(w.role)&&(!requested||w.workspace_id===requested));
 if(error||!member)return <main className="page ca-page"><p role="alert">CA manager access required.</p></main>;
 const workspaceId=String(member.workspace_id),clientId=query.clientId||null;
 const {data:allowed,error:accessError}=await s.rpc('has_plan_feature',{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:'advanced_reports'});
 if(accessError)return <main className="page ca-page"><p role="alert">Report access could not be checked. Refresh to retry.</p></main>;
 if(allowed!==true)return <main className="page ca-page"><FeatureAccess feature="Financial reports" plan="CA Practice" description="Review statement cash movement and invoice aging."/></main>;
 if(clientId&&!UUID.test(clientId))return <main className="page ca-page"><p role="alert">Select a valid client.</p></main>;
 const period=reportPeriod(query.from,query.to);
 const params=new URLSearchParams({workspaceId,...(clientId?{clientId}:{}),...(period||{})});
 const report=period?await getCAFinancialReport(s,workspaceId,clientId,period):null;
 const detailPage=typeof query.detailPage==='string'&&/^[1-9][0-9]{0,3}$/.test(query.detailPage)?Number(query.detailPage):1;
 const selected=report?.cashFlow.find(row=>row.month===query.month&&row.currency===query.currency);
 const detailHref=(month?:string,currency?:string,page=1)=>{
  const scope=new URLSearchParams(params);scope.set('tab','financial');
  if(month&&currency){scope.set('month',month);scope.set('currency',currency);scope.set('detailPage',String(page));}
  return '/ca/reports?'+scope.toString()+'#'+(month?'bank-activity-detail':'monthly-bank-activity');
 };
 const drilldown=selected&&period?await s.rpc('get_ca_bank_activity_drilldown',{
  p_workspace:workspaceId,p_client:clientId,p_from:period.from,p_to:period.to,p_month:selected.month,p_currency:selected.currency,p_page:detailPage,
 }):null;
 type DetailRow={id:string;documentId:string;date:string;amount:string;direction:'credit'|'debit';counterparty:string;sequence:number|null;unreviewed:boolean};
 const detailRows=(drilldown?.data?.rows||[]) as DetailRow[];

 return <main className="page ca-page ca-financial-report">
  <PageHeader iconKey="reports"><div><h1>Bank activity and invoice aging</h1><p className="muted">A client-scoped or practice-wide view of posted statement activity and manager-confirmed invoice payments.</p></div>{period&&report&&<div className="report-period-export"><span className="eyebrow">Current period report</span><a className="btn" href={'/api/ca/financial-report?'+params}>Download report CSV</a></div>}</PageHeader>
  <p className="status warn">Bank-derived reports are not an accrual profit and loss statement, balance sheet or tax return. The figures use extracted posted rows and registered invoices; unresolved source fields are excluded until confirmed. Review and complete statements before relying on totals. Currencies are never combined.</p>
  <form className="workflow-form card" action="/ca/reports" method="get"><input type="hidden" name="tab" value="financial"/><input type="hidden" name="workspaceId" value={workspaceId}/>{clientId&&<input type="hidden" name="clientId" value={clientId}/>}
   <label>From<input name="from" type="date" required defaultValue={query.from||period?.from}/></label><label>Through<input name="to" type="date" required defaultValue={query.to||period?.to}/></label><button className="btn primary">Run report</button></form>
  {!period?<p role="alert" className="status warn">Choose a valid period of up to five years.</p>:!report?<p role="alert" className="status warn">Report unavailable. Check client access and refresh.</p>:<>
   <section id="monthly-bank-activity" className="card section-space"><h2>Monthly bank cash movement</h2><p className="muted">Includes transfers, cash movements and other bank credits and debits; this is not income or expense classification.</p>{!report.cashFlow.length?<p>No posted transactions in this period.</p>:<TableFrame label="Monthly cash movement"><table className="mobile-card-table"><thead><tr>{['Month','Currency','Inflow','Outflow','Net','Transactions','Needs review'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{report.cashFlow.map(r=><tr key={r.month+r.currency}><td data-label="Month">{r.month}</td><td data-label="Currency">{r.currency}</td><td data-label="Inflow">{formatCurrencyDisplay(r.inflow,r.currency)}</td><td data-label="Outflow">{formatCurrencyDisplay(r.outflow,r.currency)}</td><td data-label="Net">{formatCurrencyDisplay(r.net,r.currency)}</td><td data-label="Transactions"><Link href={detailHref(r.month,r.currency)}>{r.transactionCount} · View rows</Link></td><td data-label="Needs review">{r.reviewCount}</td></tr>)}</tbody></table></TableFrame>}</section>
   {selected&&<section id="bank-activity-detail" className="card section-space" aria-labelledby="bank-detail-title">
    <div className="section-head"><div><h2 id="bank-detail-title">{selected.month} · {selected.currency} transactions</h2><p className="muted">Posted statement activity within the selected period and client scope.</p></div><Link className="btn small" href={detailHref()}>Close detail</Link></div>
    {drilldown?.error||!drilldown?.data?<p role="alert" className="status warn">Transaction detail could not load. Refresh to retry.</p>:<>
     <p><strong>{drilldown.data.count} transactions</strong> · In {formatCurrencyDisplay(drilldown.data.inflow,selected.currency)} · Out {formatCurrencyDisplay(drilldown.data.outflow,selected.currency)} · {drilldown.data.reviewCount} need review.</p>
     {detailRows.length?<TableFrame label="Bank activity records"><table className="mobile-card-table"><thead><tr><th scope="col">Date</th><th scope="col">Counterparty</th><th scope="col">Direction</th><th scope="col" className="numeric">Amount</th><th scope="col">Review</th><th scope="col">Statement</th></tr></thead><tbody>{detailRows.map(row=><tr key={row.id}><td data-label="Date">{row.date}</td><td data-label="Counterparty">{row.counterparty}</td><td data-label="Direction">{row.direction}</td><td data-label="Amount">{formatCurrencyDisplay(row.amount,selected.currency)}</td><td data-label="Review">{row.unreviewed?'Needs review':'No review flag'}</td><td data-label="Statement"><Link href={'/ca/documents/'+row.documentId+'?'+new URLSearchParams({workspaceId,...(clientId?{clientId}:{})})}>{row.sequence?'Row '+row.sequence:'Open statement'}</Link></td></tr>)}</tbody></table></TableFrame>:<p>No posted rows on this page.</p>}
     <nav className="pagination" aria-label="Bank activity detail pages"><span>Page {detailPage} of {Math.max(1,Math.ceil(drilldown.data.count/50))}</span><div>{detailPage>1&&<Link className="btn small" href={detailHref(selected.month,selected.currency,detailPage-1)}>Previous</Link>}{detailPage*50<drilldown.data.count&&<Link className="btn small" href={detailHref(selected.month,selected.currency,detailPage+1)}>Next</Link>}</div></nav>
    </>}
   </section>}
   <section className="card section-space"><h2>Outstanding invoices as of {period.to}</h2><p className="muted">Only registered invoices and confirmed payment allocations dated on or before the period end are included.</p>{!report.invoiceAging.length?<p>No outstanding registered invoices.</p>:<TableFrame label="Invoice aging"><table className="mobile-card-table"><thead><tr>{['Currency','Direction','Aging band','Outstanding','Invoices'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{report.invoiceAging.map(r=><tr key={r.currency+r.direction+r.bucket}><td data-label="Currency">{r.currency}</td><td data-label="Direction">{r.direction}</td><td data-label="Aging band">{r.bucket}</td><td data-label="Outstanding">{formatCurrencyDisplay(r.amount,r.currency)}</td><td data-label="Invoices">{r.invoiceCount}</td></tr>)}</tbody></table></TableFrame>}</section>
  </>}
 </main>;
}
