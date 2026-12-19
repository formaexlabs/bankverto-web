
import ActionIcon from '@/app/components/ActionIcon';
import PageHeader from '@/app/components/PageHeader';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import DashboardLive from './DashboardLive';
import styles from '@/app/components/WorkspaceOverview.module.css';
import {loadPersonalOverview} from '@/lib/personal-overview';
import {indiaCalendarDate} from '@/lib/india';
import {formatCurrencyDecimal} from '@/lib/decimal-format';
import {FileUp,ArrowUpRight,Wallet,ChartNoAxesCombined,ListChecks,CalendarClock} from 'lucide-react';

function nextMonthlyResetLabel(now=new Date()){
 const reset=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1));
 return reset.toLocaleDateString('en-IN',{month:'short',day:'numeric',timeZone:'Asia/Kolkata'})+' at 05:30 IST';
}

export default async function Dashboard(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;

 const {data:personalId}=await supabase.rpc('ensure_personal_workspace');
 if(!personalId)return <main className='shell dashboard'><div className='card' style={{marginTop:48}}><h1>Personal workspace unavailable</h1><p className='muted'>We could not open your workspace. Please refresh and try again.</p><Link className='btn' href='/workspaces?choose=1'>View workspaces</Link></div></main>;

 const [{data:docs,error:documentsError,count:documentCount},{data:adminAllowed},{data:entitlements,error:planError},{data:usage,error:usageError},{count:reviewCount,error:reviewError},{count:processingCount,error:processingError},{count:issueCount,error:issueError}]=await Promise.all([
  supabase.from('documents').select('id,original_filename,status,created_at',{count:'exact'}).eq('workspace_id',personalId).order('created_at',{ascending:false}).limit(10),
  supabase.rpc('is_admin'),
  supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id}),
  supabase.rpc('get_monthly_personal_usage',{p_user_id:user.id}),
  supabase.from('transactions').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).eq('review_required',true).not('duplicate_candidate','is',true),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).in('status',['uploaded','queued','processing']),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).in('status',['failed','awaiting_input','partial'])
 ]);
 const finance=await loadPersonalOverview(supabase,user.id,personalId,indiaCalendarDate());
 const recent=docs||[];
 const recentIds=recent.map(doc=>doc.id);
 const {data:jobs}=recentIds.length?await supabase.from('processing_jobs').select('id,document_id,status,progress,stage,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows').in('document_id',recentIds):{data:[]};

 const plan=entitlements?.[0];
 const uploadLimit=plan?.upload_limit;
 const pageLimit=plan?.page_limit;
 const monthlyUploads=Number(usage?.[0]?.upload_count||0);
 const monthlyPages=Number(usage?.[0]?.page_count||0);
 const processingIssues=issueError?null:(issueCount??0);
 const attention=reviewError||issueError?null:(issueCount??0)+(reviewCount??0);
 const activeJobs=processingError?null:(processingCount??0);
 const resetLabel=nextMonthlyResetLabel();

 return <main className={'shell dashboard '+styles.overview}>
  <PageHeader iconKey="overview" className={styles.header}>
   <div className='workbench-title'><span className='workbench-kicker'>Personal Finance</span><h1>Overview</h1><p className='muted'>Your statements, financial records and tasks that need attention.</p></div>
   <div className={styles.headerActions}><Link className={styles.primaryAction} href='/upload'><FileUp size={18} aria-hidden="true"/>Upload statement <ArrowUpRight size={16} aria-hidden="true"/></Link></div>
  </PageHeader>
  <section className={styles.summary} aria-labelledby="overview-metrics"><div className={styles.panelHeading}><h2 id="overview-metrics">Statement activity</h2><span>All records in this workspace</span></div>
   <dl className={styles.metrics}>
    <div><dt>Statements</dt><dd>{documentsError?'—':documentCount??0}</dd><Link className='overview-metric-action' href='/transactions?tab=statements'>All statements <ActionIcon name="external"/></Link></div>
    <div><dt>In pipeline</dt><dd>{activeJobs??'—'}</dd><Link className='overview-metric-action' href='/transactions?tab=statements'>View processing <ActionIcon name="external"/></Link></div>
    <div data-attention={attention===null?'unknown':attention>0?'required':'clear'}><dt>Needs attention</dt><dd>{attention??'—'}</dd><p>{processingIssues===null?'Statement status unavailable':`${processingIssues} statement ${processingIssues===1?'issue':'issues'}`} · {reviewError?'Review status unavailable':`${reviewCount??0} ${(reviewCount??0)===1?'transaction':'transactions'} to review`}</p></div>
    <div><dt>Monthly uploads</dt><dd>{adminAllowed===true?'∞':plan&&!usageError&&!planError?`${monthlyUploads}/${uploadLimit??'∞'}`:'—'}</dd><p>{adminAllowed===true?'Unlimited uploads':plan&&!usageError&&!planError?`${monthlyPages}/${pageLimit??'∞'} pages used · Resets ${resetLabel}`:'Usage information unavailable'}</p>{adminAllowed!==true&&plan&&!usageError&&!planError&&uploadLimit!=null&&monthlyUploads>=uploadLimit&&<Link className='overview-metric-action' href='/settings?tab=billing'>View usage <ActionIcon name="external"/></Link>}</div>
   </dl>
  </section>
  <section className={styles.summary} aria-labelledby="finance-overview"><div className={styles.panelHeading}><h2 id="finance-overview">Your financial overview</h2><span>This month · imported records</span></div><dl className={styles.metrics}>
    <div><dt>Net account movement</dt><dd style={{fontSize:'1.15rem'}}>{finance.cashFlow===null?'—':finance.cashFlow.length?finance.cashFlow.map(v=><span key={v.currency} style={{display:'block'}}>{formatCurrencyDecimal(v.net_movement,v.currency)}</span>):'No activity'}</dd><Link className="overview-metric-action" href="/analytics">View cash flow <ArrowUpRight size={14}/></Link></div>
    <div><dt>Budgets over limit</dt><dd>{finance.budgetsOver??'—'}</dd>{finance.projectedOver!==null&&<p>{finance.projectedOver} may exceed limits including estimated renewals.</p>}<Link className="overview-metric-action" href="/plan">View budgets <ArrowUpRight size={14}/></Link></div>
    <div><dt>Estimated renewals this month</dt><dd>{finance.commitmentsStatus==='available'?finance.renewals.length:finance.commitmentsStatus==='plan'?'Plus':'—'}</dd>{finance.renewals.slice(0,2).map(v=><p key={v.merchant_name+v.currency}>{v.merchant_name}: {v.estimated_date} · {formatCurrencyDecimal(v.amount,v.currency)}</p>)}<Link className="overview-metric-action" href="/plan?tab=subscriptions">View subscriptions <ArrowUpRight size={14}/></Link></div>
    <div><dt>Latest statement balances</dt><dd style={{fontSize:'1rem'}}>{finance.accounts===null?'—':finance.accounts.length?finance.accounts.slice(0,3).map(a=><span key={a.id} style={{display:'block',marginBottom:6}}><Link href={'/accounts/'+a.id}>{a.name}</Link>: {a.balance!==null?formatCurrencyDecimal(a.balance,a.currency):'Unavailable'}{a.balance!==null&&<small style={{display:'block',fontWeight:400}}>{a.date} · {a.verified?'Verified':'Extracted; check source'}</small>}{(a.missingPeriods||a.unknownPeriods)?<small style={{display:'block',fontWeight:400}}>{a.missingPeriods?`${a.missingPeriods} ${a.missingPeriods===1?'month':'months'} without a statement`:''}{a.missingPeriods&&a.unknownPeriods?' · ':''}{a.unknownPeriods?`${a.unknownPeriods} ${a.unknownPeriods===1?'statement':'statements'} with no stated period`:''}</small>:null}</span>):'No accounts'}</dd><Link className="overview-metric-action" href="/accounts">All accounts <ArrowUpRight size={14}/></Link></div>
   </dl></section>
  {documentsError&&<p role='alert' className='status warn'>Statements could not load. Refresh to retry.</p>}
  {(processingError||issueError||reviewError||planError||usageError)&&<p role='status' className='status warn'>Some workspace or plan counts are unavailable. Refresh to try again; missing counts are shown as a dash.</p>}
  <div className={styles.workArea}>
   <div className={styles.records}><DashboardLive initialDocs={recent} initialJobs={jobs||[]} workspaceId={personalId}/></div>
   <aside className={styles.taskRail} aria-label="Workspace tasks">
    <section className={styles.taskPanel}><div className={styles.panelHeading}><h2>Review queue</h2><ListChecks size={18} aria-hidden="true"/></div>
     {attention===null?<p className={styles.note}>Review counts unavailable. Refresh to check current status.</p>:attention===0?<p className={styles.note}>No statements or transactions currently waiting for review.</p>:null}
     {!reviewError&&(reviewCount??0)>0&&<Link className={styles.taskLink} href='/transactions?review=1'><span><strong>Review transactions</strong><small>{reviewCount} flagged for review</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link>}
     {!issueError&&(issueCount??0)>0&&<Link className={styles.taskLink} href='/transactions?tab=statements'><span><strong>Review statement issues</strong><small>{issueCount} statement issues</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link>}
    </section>
    <section className={styles.taskPanel}><div className={styles.panelHeading}><h2>Manage your finances</h2></div>
     <Link className={styles.taskLink} href='/accounts'><Wallet size={18} aria-hidden="true"/><span><strong>Accounts</strong><small>Organise your financial records</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link>
     <Link className={styles.taskLink} href='/analytics'><ChartNoAxesCombined size={18} aria-hidden="true"/><span><strong>Cash flow &amp; spending</strong><small>Explore your imported transactions</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link>
     <Link className={styles.taskLink} href='/plan?tab=budgets'><CalendarClock size={18} aria-hidden="true"/><span><strong>Budgets</strong><small>View your spending plans</small></span><ArrowUpRight size={16} aria-hidden="true"/></Link>
    </section>
   </aside>
  </div>
 </main>;
}
