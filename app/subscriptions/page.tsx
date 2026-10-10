import {formatDate} from '@/lib/display-date';
import {indiaCalendarDate} from '@/lib/india';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import Link from "next/link";
import AppNav from "../components/AppNav";
import {createClient} from "@/lib/supabase/server";
import {formatCurrencyDecimal} from "@/lib/decimal-format";

type Insight={
 merchant_name:string;currency:string;is_subscription:boolean;is_recurring:boolean;transaction_count:number;
 average_amount:string;min_amount:string;max_amount:string;latest_amount:string;previous_amount:string|null;
 latest_date:string;previous_date:string|null;interval_days:string|null;
};

const money=(value:string,code:string)=>formatCurrencyDecimal(value,code);
const cadence=(days:string|null)=>{const n=Number(days);if(!Number.isFinite(n)||n<=0)return "Cadence not established";if(n<10)return `About every ${Math.round(n)} days`;if(n<22)return "About every two weeks";if(n<45)return "About monthly";if(n<75)return "About every two months";if(n<120)return "About quarterly";if(n<220)return "About twice a year";return "About yearly"};
const nextDate=(latest:string,days:string|null)=>{const n=Number(days);if(!Number.isFinite(n)||n<=0)return null;const d=new Date(latest+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+Math.max(1,Math.round(n)));return d};

export default async function SubscriptionsPage(){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspaceId}=await s.rpc("ensure_personal_workspace");
 if(!workspaceId)return <main className="shell dashboard"><AppNav/><section className="card"><h1>Workspace unavailable</h1><Link className="btn" href="/workspaces">View workspaces</Link></section></main>;
 const [{data:rows,error},{data:calendarAccess},{data:priceAccess}]=await Promise.all([
  s.rpc("get_personal_recurring_insights",{p_from:null,p_to:indiaCalendarDate()}),
  s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:"subscription_calendar"}),
  s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:"subscription_price_change_detection"})
 ]);
 const insights=(rows||[]) as Insight[];
 const subscriptions=insights.filter(x=>x.is_subscription);
 const recurring=insights.filter(x=>!x.is_subscription&&x.is_recurring);
 const upcoming=calendarAccess===true?subscriptions.map(x=>({x,date:nextDate(x.latest_date,x.interval_days)})).filter((x):x is {x:Insight;date:Date}=>!!x.date).sort((a,b)=>a.date.getTime()-b.date.getTime()).slice(0,12):[];
 return <main className="shell dashboard"><AppNav/>
  <PageHeader><div><h1>Subscriptions</h1><p className="muted">These patterns come from past transactions. A recurring payment does not confirm a subscription or future charge.</p></div><Link className="btn" href="/transactions">Open transactions</Link></PageHeader>
  {error&&<div role="alert" className="status warn">Recurring-payment insights could not load. Refresh this page to try again.</div>}
  {!error&&insights.length===0?<section className="analytics-empty"><h2>No recurring payments detected yet.</h2><p>Process more statements to establish recurring patterns and subscription evidence.</p><Link className="btn primary" href="/upload">Upload statement</Link></section>:<>
   <section className="grid grid3">
    <div className="card"><div className="eyebrow">Subscriptions detected</div><div className="metric">{subscriptions.length}</div><p className="muted">Transactions explicitly classified as subscriptions.</p></div>
    <div className="card"><div className="eyebrow">Other recurring</div><div className="metric">{recurring.length}</div><p className="muted">Repeated debits that may not be subscriptions.</p></div>
    <div className="card"><div className="eyebrow">Calendar</div><strong>{calendarAccess===true?"Enabled":"Plus feature"}</strong><p className="muted">{calendarAccess===true?"Upcoming dates are estimates from observed intervals.":"Upgrade to Plus to see an estimated subscription calendar and price-change signals."}</p>{calendarAccess!==true&&<Link className="btn small" href="/billing/upgrade">Upgrade</Link>}</div>
   </section>

   {calendarAccess===true&&<section className="card" style={{marginTop:18}}><div className="section-head"><div><h2>Estimated subscription calendar</h2><p className="muted">Dates are estimated from past payments. The merchant may charge on a different date.</p></div></div>{upcoming.length===0?<p className="muted">More history is needed to estimate upcoming dates.</p>:<TableFrame label="Recurring payments" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Estimated date</th><th scope="col">Merchant</th><th scope="col">Latest amount</th><th scope="col">Observed cadence</th>{priceAccess===true&&<th scope="col">Price signal</th>}</tr></thead><tbody>{upcoming.map(({x,date})=>{const changed=x.previous_amount!=null&&Number(x.previous_amount)!==Number(x.latest_amount);return <tr key={x.merchant_name+"-"+x.currency}><td data-label="Estimated date">{formatDate(date.toISOString())}</td><td data-label="Merchant"><strong>{x.merchant_name}</strong></td><td data-label="Latest amount">{money(x.latest_amount,x.currency)}</td><td data-label="Cadence">{cadence(x.interval_days)}</td>{priceAccess===true&&<td data-label="Price signal">{changed?<span className="status warn">Latest {money(x.latest_amount,x.currency)} · previous {money(x.previous_amount!,x.currency)}</span>:<span className="muted">No latest change detected</span>}</td>}</tr>})}</tbody></table></TableFrame>}</section>}

   <section className="card" style={{marginTop:18}}><div className="section-head"><div><h2>Detected recurring activity</h2><p className="muted">Amounts stay separated by currency and are calculated from debit transactions only.</p></div></div><TableFrame label="Recurring payments" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Merchant / counterparty</th><th scope="col">Classification</th><th scope="col">Latest</th><th scope="col">Average</th><th scope="col">Occurrences</th><th scope="col">Cadence</th></tr></thead><tbody>{insights.map(x=><tr key={x.merchant_name+"-"+x.currency}><td data-label="Merchant"><strong>{x.merchant_name}</strong><div className="muted">Latest {formatDate(x.latest_date)}</div></td><td data-label="Classification">{x.is_subscription?"Subscription":"Recurring payment"}</td><td data-label="Latest">{money(x.latest_amount,x.currency)}</td><td data-label="Average">{money(x.average_amount,x.currency)}</td><td data-label="Occurrences">{x.transaction_count}</td><td data-label="Cadence">{cadence(x.interval_days)}</td></tr>)}</tbody></table></TableFrame></section>
  </>}
 </main>;
}

