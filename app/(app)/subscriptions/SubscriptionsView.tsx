import {formatDate} from '@/lib/display-date';
import {indiaCalendarDate} from '@/lib/india';
import {nextObservedSubscriptionDate} from '@/lib/subscription-estimates';
import TableFrame from "@/app/components/TableFrame";
import PageHeader from '@/app/components/PageHeader';
import styles from '@/app/components/WorkspaceDesk.module.css';
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import {equalDecimals} from "@/lib/decimal-format";

type Insight={
 merchant_name:string;currency:string;is_subscription:boolean;is_recurring:boolean;transaction_count:number;
 average_amount:string;min_amount:string;max_amount:string;latest_amount:string;previous_amount:string|null;
 latest_date:string;previous_date:string|null;interval_days:string|null;
};

const money=(value:string,code:string)=>{
 const currency=/^[A-Za-z]{3}$/.test(code||"")?code.toUpperCase():"INR";
 const numeric=Number(value);
 if(!Number.isFinite(numeric))return String(value);
 // Decimal strings are passed through so long values are not rounded by binary floats.
 return new Intl.NumberFormat("en-IN",{style:"currency",currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value as unknown as number);
};
const cadence=(days:string|null)=>{const n=Number(days);if(!Number.isFinite(n)||n<=0)return "Cadence not established";if(n<10)return `About every ${Math.round(n)} days`;if(n<22)return "About every two weeks";if(n<45)return "About monthly";if(n<75)return "About every two months";if(n<120)return "About quarterly";if(n<220)return "About twice a year";return "About yearly"};

export default async function SubscriptionsPage(){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:workspaceId}=await s.rpc("ensure_personal_workspace");
 if(!workspaceId)return <main className="shell dashboard"><section className="card"><h1>Workspace unavailable</h1><Link className="btn" href="/workspaces?choose=1">View workspaces</Link></section></main>;
 const today=indiaCalendarDate();
 const [{data:rows,error},{data:calendarAccess,error:calendarError},{data:priceAccess,error:priceError}]=await Promise.all([
  s.rpc("get_personal_recurring_insights",{p_from:null,p_to:today}),
  s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:"subscription_calendar"}),
  s.rpc("has_plan_feature",{p_user_id:user.id,p_workspace_id:workspaceId,p_feature_key:"subscription_price_change_detection"})
 ]);
 const insights=(rows||[]) as Insight[];
 const subscriptions=insights.filter(x=>x.is_subscription);
 const recurring=insights.filter(x=>!x.is_subscription&&x.is_recurring);
 const upcoming=calendarAccess===true&&!error?subscriptions.map(x=>({x,date:nextObservedSubscriptionDate(x.latest_date,x.interval_days,today)})).filter((x):x is {x:Insight;date:Date}=>!!x.date).sort((a,b)=>a.date.getTime()-b.date.getTime()).slice(0,12):[];
 return <main className={"shell dashboard subscriptions-page "+styles.desk+' '+styles.subscriptions}>
  <PageHeader iconKey="subscriptions" className={styles.header}><div><h1>Subscriptions</h1><p className="muted">These patterns come from past transactions. A recurring payment does not confirm a subscription or future charge.</p></div><div className="section-actions"><Link className="btn" href="/transactions">Open transactions</Link><Link className="btn" href="/plan">Open budgets</Link></div></PageHeader>
  {error?<section className="analytics-empty" role="alert"><h2>Subscription insights unavailable</h2><p>Recurring-payment records could not load. No subscription or payment counts can be verified.</p><Link className="btn" href="/plan?tab=subscriptions">Retry loading</Link></section>:insights.length===0?<section className="analytics-empty"><h2>No recurring payments detected yet.</h2><p>Process more statements to establish recurring patterns and subscription evidence.</p><Link className="btn primary" href="/upload">Upload statement</Link></section>:<>
   <section className={styles.recurringSummary} aria-label="Recurring activity summary">
    <div className="card"><div className="eyebrow">Subscriptions detected</div><div className="metric">{subscriptions.length}</div><p className="muted">Transactions explicitly classified as subscriptions.</p></div>
    <div className="card"><div className="eyebrow">Other recurring</div><div className="metric">{recurring.length}</div><p className="muted">Repeated debits that may not be subscriptions.</p></div>
    <div className="card"><div className="eyebrow">Calendar</div><strong>{calendarAccess===true?"Enabled":calendarAccess===false&&!calendarError?"Plus feature":"Unavailable"}</strong><p className="muted">{calendarAccess===true?"Dates are estimates, not confirmed charges.":calendarAccess===false&&!calendarError?"Available on Plus: estimated subscription dates and price-change signals.":"Calendar access could not be verified. Refresh to retry."}</p>{calendarAccess===false&&!calendarError&&<Link className="btn small" href="/settings?tab=billing&billingView=plans">Compare plans</Link>}</div>
   </section>

   <nav className={"record-filters subscription-jump-links "+styles.jumpLinks} aria-label="Subscription sections">{calendarAccess===true&&<a href="#subscription-calendar">Estimated calendar</a>}<a href="#recurring-activity">Recurring activity</a></nav>
   <div className={styles.recurringDesk}>
   {calendarAccess===true&&<section id="subscription-calendar" className={"card section-space "+styles.calendar}><div className="section-head"><div><h2>Estimated subscription calendar</h2><p className="muted">Projected only from recently observed intervals. These are not scheduled or confirmed future charges.</p></div></div>{priceError&&<p role="status" className="status warn">Price-change signals could not be verified.</p>}{upcoming.length===0?<p className="muted">No sufficiently recent payment pattern to estimate safely. A previously observed subscription may have stopped.</p>:<TableFrame label="Recurring payments" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Estimated date</th><th scope="col">Merchant</th><th scope="col" className="numeric">Latest amount</th><th scope="col">Observed cadence</th>{priceAccess===true&&<th scope="col">Price signal</th>}</tr></thead><tbody>{upcoming.map(({x,date})=>{const changed=x.previous_amount!=null&&!equalDecimals(x.previous_amount,x.latest_amount);return <tr key={x.merchant_name+"-"+x.currency}><td data-label="Estimated date">{formatDate(date.toISOString())}</td><td data-label="Merchant"><Link href={"/transactions?"+new URLSearchParams({q:x.merchant_name,flow:"debit"})}><strong>{x.merchant_name}</strong></Link></td><td data-label="Latest amount">{money(x.latest_amount,x.currency)}</td><td data-label="Cadence">{cadence(x.interval_days)}</td>{priceAccess===true&&<td data-label="Price signal">{changed?<span className="status warn">Latest {money(x.latest_amount,x.currency)} · previous {money(x.previous_amount!,x.currency)}</span>:<span className="muted">No latest change detected</span>}</td>}</tr>})}</tbody></table></TableFrame>}</section>}

   <section id="recurring-activity" className={"card section-space "+styles.recurringRecords}><div className="section-head"><div><h2>Detected recurring activity</h2><p className="muted">Amounts stay separated by currency and are calculated from debit transactions only.</p></div></div><TableFrame label="Recurring payments" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Merchant / counterparty</th><th scope="col">Classification</th><th scope="col" className="numeric">Latest</th><th scope="col" className="numeric">Average</th><th scope="col" className="numeric">Occurrences</th><th scope="col">Cadence</th></tr></thead><tbody>{insights.map(x=><tr key={x.merchant_name+"-"+x.currency}><td data-label="Merchant"><Link href={"/transactions?"+new URLSearchParams({q:x.merchant_name,flow:"debit"})}><strong>{x.merchant_name}</strong></Link><div className="muted">Latest {formatDate(x.latest_date)}</div></td><td data-label="Classification">{x.is_subscription?"Subscription":"Recurring payment"}</td><td data-label="Latest">{money(x.latest_amount,x.currency)}</td><td data-label="Average">{money(x.average_amount,x.currency)}</td><td data-label="Occurrences">{x.transaction_count}</td><td data-label="Cadence">{cadence(x.interval_days)}</td></tr>)}</tbody></table></TableFrame></section></div>
  </>}
 </main>;
}
