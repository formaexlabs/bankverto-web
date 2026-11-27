import Link from 'next/link';
import {cookies} from 'next/headers';
import PageHeader from '@/app/components/PageHeader';
import TableFrame from '@/app/components/TableFrame';
import {createClient} from '@/lib/supabase/server';
import {getCAFinancialReport,reportPeriod} from '@/lib/ca-financial-report';
import {formatCurrencyDisplay} from '@/lib/decimal-format';
import FeatureAccess from '@/app/components/FeatureAccess';
import {UUID} from '@/lib/workflow-context';

export default async function FinancialReport({query}:{query:{workspaceId?:string;clientId?:string;from?:string;to?:string}}){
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
 return <main className="page ca-page">
  <PageHeader iconKey="reports"><div><h1>Bank activity and invoice aging</h1><p className="muted">A client-scoped or practice-wide view of posted statement activity and manager-confirmed invoice payments.</p></div>{period&&report&&<a className="btn" href={'/api/ca/financial-report?'+params}>Download report CSV</a>}</PageHeader>
  <p className="status warn">Bank-derived reports are not an accrual profit and loss statement, balance sheet or tax return. The figures use extracted posted rows and registered invoices; unresolved source fields are excluded until confirmed. Review and complete statements before relying on totals. Currencies are never combined.</p>
  <form className="workflow-form card" action="/ca/reports" method="get"><input type="hidden" name="tab" value="financial"/><input type="hidden" name="workspaceId" value={workspaceId}/>{clientId&&<input type="hidden" name="clientId" value={clientId}/>}
   <label>From<input name="from" type="date" required defaultValue={query.from||period?.from}/></label><label>Through<input name="to" type="date" required defaultValue={query.to||period?.to}/></label><button className="btn primary">Run report</button></form>
  {!period?<p role="alert" className="status warn">Choose a valid period of up to five years.</p>:!report?<p role="alert" className="status warn">Report unavailable. Check client access and refresh.</p>:<>
   <section className="card section-space"><h2>Monthly bank cash movement</h2><p className="muted">Includes transfers, cash movements and other bank credits and debits; this is not income or expense classification.</p>{!report.cashFlow.length?<p>No posted transactions in this period.</p>:<TableFrame label="Monthly cash movement"><table className="mobile-card-table"><thead><tr>{['Month','Currency','Inflow','Outflow','Net','Transactions','Needs review'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{report.cashFlow.map(r=><tr key={r.month+r.currency}><td data-label="Month">{r.month}</td><td data-label="Currency">{r.currency}</td><td data-label="Inflow">{formatCurrencyDisplay(r.inflow,r.currency)}</td><td data-label="Outflow">{formatCurrencyDisplay(r.outflow,r.currency)}</td><td data-label="Net">{formatCurrencyDisplay(r.net,r.currency)}</td><td data-label="Transactions">{r.transactionCount}</td><td data-label="Needs review">{r.reviewCount}</td></tr>)}</tbody></table></TableFrame>}</section>
   <section className="card section-space"><h2>Outstanding invoices as of {period.to}</h2><p className="muted">Only registered invoices and confirmed payment allocations dated on or before the period end are included.</p>{!report.invoiceAging.length?<p>No outstanding registered invoices.</p>:<TableFrame label="Invoice aging"><table className="mobile-card-table"><thead><tr>{['Currency','Direction','Aging band','Outstanding','Invoices'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{report.invoiceAging.map(r=><tr key={r.currency+r.direction+r.bucket}><td data-label="Currency">{r.currency}</td><td data-label="Direction">{r.direction}</td><td data-label="Aging band">{r.bucket}</td><td data-label="Outstanding">{formatCurrencyDisplay(r.amount,r.currency)}</td><td data-label="Invoices">{r.invoiceCount}</td></tr>)}</tbody></table></TableFrame>}</section>
  </>}
 </main>;
}
