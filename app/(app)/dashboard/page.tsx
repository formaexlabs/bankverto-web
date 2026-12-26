import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import DashboardLive from './DashboardLive';
import CapsuleButton from '@/app/components/caldera/CapsuleButton';
import styles from '@/app/components/WorkspaceOverview.module.css';
import {loadPersonalOverview} from '@/lib/personal-overview';
import {indiaCalendarDate} from '@/lib/india';
import {formatCurrencyDecimal} from '@/lib/decimal-format';
import {FileUp,ArrowUpRight,Wallet,ArrowLeftRight,CalendarClock,CircleHelp,AlertCircle,ChevronRight} from 'lucide-react';

function nextMonthlyResetLabel(now=new Date()){
 const reset=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1));
 return reset.toLocaleDateString('en-IN',{month:'short',day:'numeric',timeZone:'Asia/Kolkata'});
}

/** Upper bound for each server-side data stage; a stalled backend must not hold the view open. */
const LOAD_TIMEOUT_MS=8000;
type Finance=Awaited<ReturnType<typeof loadPersonalOverview>>;
const UNAVAILABLE_FINANCE:Finance={
 cashFlow:null,
 latestActivity:null,
 currentMonthLabel:'this month',
 currentMonthShort:'this month',
 commitmentsStatus:'unavailable',
 renewals:[],
 accounts:null,
};

/** Resolves to null on timeout or rejection so callers render an inline unavailable state instead of throwing to error.tsx. */
async function bounded<T>(work:PromiseLike<T>):Promise<T|null>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  return await Promise.race([Promise.resolve(work),new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),LOAD_TIMEOUT_MS)})]);
 }catch{
  return null;
 }finally{
  if(timer)clearTimeout(timer);
 }
}

function OverviewRetry({title,body}:{title:string;body:string}){
 return <main className='shell dashboard'><div className='card' role='alert' style={{marginTop:48}}><h1>{title}</h1><p className='muted'>{body}</p><div className='row-actions'><Link className='btn primary' href='/dashboard' prefetch={false}>Retry</Link><Link className='btn' href='/workspaces?choose=1'>View workspaces</Link></div></div></main>;
}

export default async function Dashboard(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;

 const workspace=await bounded(supabase.rpc('ensure_personal_workspace'));
 const personalId=workspace?.data;
 if(!personalId)return <OverviewRetry title='Personal workspace unavailable' body='We could not open your workspace. Retry, or choose a workspace.'/>;

 const loaded=await bounded(Promise.all([
  supabase.from('documents').select('id,original_filename,status,created_at',{count:'exact'}).eq('workspace_id',personalId).order('created_at',{ascending:false}).limit(10),
  supabase.rpc('is_admin'),
  supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id}),
  supabase.rpc('get_monthly_personal_usage',{p_user_id:user.id}),
  supabase.from('transactions').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).eq('review_required',true).not('duplicate_candidate','is',true),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).in('status',['uploaded','queued','processing']),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).in('status',['failed','awaiting_input','partial']),
 ]));
 if(!loaded)return <OverviewRetry title='Overview is taking too long to load' body='Your statements and records are safe. The request did not finish in time. Retry to load this view again.'/>;
 const [{data:docs,error:documentsError,count:documentCount},{data:adminAllowed},{data:entitlements,error:planError},{data:usage,error:usageError},{count:reviewCount,error:reviewError},{count:processingCount,error:processingError},{count:issueCount,error:issueError}]=loaded;
 const financeResult=await bounded(loadPersonalOverview(supabase,user.id,personalId,indiaCalendarDate()));
 const chargedAgainResult=await bounded(supabase.from('recurring_subscriptions').select('id,display_name,charged_again_at').eq('user_id',user.id).eq('workspace_id',personalId).eq('status','charged_again').limit(5));
 const chargedAgain=(chargedAgainResult&&!chargedAgainResult.error&&Array.isArray(chargedAgainResult.data))?chargedAgainResult.data:[];
 const finance=financeResult??UNAVAILABLE_FINANCE;
 const recent=docs||[];
 const recentIds=recent.map(doc=>doc.id);
 const jobsResult=recentIds.length?await bounded(supabase.from('processing_jobs').select('id,document_id,status,progress,stage,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows').in('document_id',recentIds)):{data:[]};
 const jobs=jobsResult?.data;
 const secondaryUnavailable=financeResult===null||(recentIds.length>0&&(jobsResult===null||Boolean((jobsResult as {error?:unknown}).error)));

 const plan=entitlements?.[0];
 const uploadLimit=plan?.upload_limit;
 const pageLimit=plan?.page_limit;
 const monthlyUploads=Number(usage?.[0]?.upload_count||0);
 const monthlyPages=Number(usage?.[0]?.page_count||0);
 const processingIssues=issueError?null:(issueCount??0);
 const needsReview=reviewError?null:(reviewCount??0);
 const attention=reviewError||issueError?null:(issueCount??0)+(reviewCount??0);
 const activeJobs=processingError?null:(processingCount??0);
 const resetLabel=nextMonthlyResetLabel();
 const hasActionBanner=(needsReview??0)>0||(processingIssues??0)>0;
 const accountsWithUnknownPeriod=Boolean(finance.accounts?.some(a=>(a.unknownPeriods??0)>0));

 return <main className={'shell dashboard '+styles.overview}>
  <header className={styles.header}>
   <div className={styles.headerCopy}>
    <h1>Overview</h1>
    <p>Your statements, balances, and items that need review.</p>
   </div>
   <div className={styles.headerActions}>
    <CapsuleButton href='/upload' variant='primary' className={styles.uploadCta}>
     <FileUp size={17} strokeWidth={2} aria-hidden="true"/>
     Upload statement
    </CapsuleButton>
   </div>
  </header>

  <section aria-label="Workspace metrics" className={styles.summary}>
   <dl className={styles.metrics}>
    <div className={styles.metricTile}>
     <dt>Statements</dt>
     <dd>{documentsError?'—':documentCount??0}</dd>
     <Link className={'overview-metric-action '+styles.tileLink} href='/transactions?tab=statements'>View all</Link>
    </div>
    <div className={styles.metricTile}>
     <dt>In pipeline</dt>
     <dd>{activeJobs??'—'}</dd>
     <span className={styles.tileMeta}>{activeJobs===0?'All caught up':activeJobs===null?'Status unavailable':'Processing now'}</span>
    </div>
    <div className={styles.metricTile} data-attention={attention===null?'unknown':attention>0?'required':'clear'}>
     <dt>Needs attention</dt>
     <dd>{attention??'—'}</dd>
     <span className={styles.tileMeta}>
      {processingIssues===null?'Issues unavailable':`${processingIssues} ${processingIssues===1?'issue':'issues'}`} · {needsReview===null?'Review unavailable':`${needsReview} to review`}
     </span>
    </div>
    <div className={styles.metricTile}>
     <dt>Monthly uploads</dt>
     <dd>{adminAllowed===true?'∞':plan&&!usageError&&!planError?`${monthlyUploads}/${uploadLimit??'∞'}`:'—'}</dd>
     {adminAllowed===true
      ?<span className={styles.tileMeta}>Unlimited uploads</span>
      :plan&&!usageError&&!planError
       ?<span className={styles.tileMeta}>{`${monthlyPages}/${pageLimit??'∞'} pages · Resets ${resetLabel} at 05:30 IST`}</span>
       :<span className={styles.tileMeta}>Usage unavailable</span>}
     {adminAllowed!==true&&plan&&!usageError&&!planError&&uploadLimit!=null&&monthlyUploads>=uploadLimit&&<Link className={'overview-metric-action '+styles.tileLink} href='/settings?tab=billing'>View usage</Link>}
    </div>
   </dl>
  </section>

  {hasActionBanner&&<section className={styles.actionBanner} aria-label="Items waiting for review">
   <div className={styles.actionBannerCopy}>
    <span className={styles.actionBannerDot} aria-hidden="true"/>
    <p>
     {(needsReview??0)>0&&<><strong>{needsReview!.toLocaleString('en-IN')}</strong> {(needsReview??0)===1?'transaction':'transactions'} waiting for review</>}
     {(needsReview??0)>0&&(processingIssues??0)>0&&<span className={styles.actionBannerSep} aria-hidden="true">·</span>}
     {(processingIssues??0)>0&&<><strong>{processingIssues}</strong> statement {(processingIssues??0)===1?'issue':'issues'}</>}
    </p>
   </div>
   <div className={styles.actionBannerActions}>
    {(processingIssues??0)>0&&<Link className={styles.subtleLink} href='/transactions?tab=statements'>Review statement issues</Link>}
    {(needsReview??0)>0&&<CapsuleButton href='/transactions?review=1' variant='outline' className={styles.bannerCta}>
     Review transactions <ChevronRight size={15} strokeWidth={2} aria-hidden="true"/>
    </CapsuleButton>}
   </div>
  </section>}

  {chargedAgain.length>0&&<p role='alert' className={styles.inlineAlert}>
   <AlertCircle size={17} aria-hidden="true"/>
   <span><strong>Charged again after cancellation started:</strong> {chargedAgain.map(row=>row.display_name).join(', ')}. Review the mandate in your bank or UPI app.</span>
   <Link className={styles.subtleLink} href='/subscriptions'>Review subscriptions</Link>
  </p>}
  {documentsError&&<p role='alert' className={styles.inlineAlert}><AlertCircle size={17} aria-hidden="true"/><span>Statements could not load. Refresh to retry.</span></p>}
  {(processingError||issueError||reviewError||planError||usageError)&&<p role='status' className={styles.inlineAlert}><AlertCircle size={17} aria-hidden="true"/><span>Some workspace or plan counts are unavailable. Refresh to try again; missing counts appear as a dash.</span></p>}
  {secondaryUnavailable&&<p role='status' className={styles.inlineAlert}><AlertCircle size={17} aria-hidden="true"/><span>Part of this overview did not load in time.</span><Link className={styles.subtleLink} href='/dashboard' prefetch={false}>Retry</Link></p>}

  <div className={styles.workArea}>
   <div className={styles.records}>
    <section className={styles.snapshotGrid} aria-label="Financial summary">
     <article className={styles.snapshotCard}>
      <div className={styles.snapshotHead}>
       <h2>Net account movement</h2>
       <span className={styles.periodTag}>{finance.currentMonthLabel}</span>
      </div>
      {finance.cashFlow===null?(
       <div className={styles.snapshotBody}>
        <p className={styles.snapshotValue}>—</p>
        <p className={styles.snapshotNote}>Movement data unavailable right now.</p>
       </div>
      ):finance.cashFlow.length>0?(
       <div className={styles.snapshotBody}>
        <div className={styles.snapshotValues}>
         {finance.cashFlow.map(v=><p key={v.currency} className={styles.snapshotValue}>{formatCurrencyDecimal(v.net_movement,v.currency)}</p>)}
        </div>
        <p className={styles.snapshotNote}>Net change from imported {finance.currentMonthShort} records.</p>
       </div>
      ):finance.latestActivity?(
       <div className={styles.snapshotBody}>
        <p className={styles.snapshotFallbackLabel}>No {finance.currentMonthShort} activity · Latest data: {finance.latestActivity.label}</p>
        <div className={styles.snapshotValues}>
         {finance.latestActivity.rows.map(v=><p key={v.currency} className={styles.snapshotValue}>{formatCurrencyDecimal(v.net_movement,v.currency)}</p>)}
        </div>
        <p className={styles.snapshotNote}>Showing net movement for your latest imported month.</p>
       </div>
      ):(
       <div className={styles.snapshotBody}>
        <p className={styles.snapshotValue}>No activity</p>
        <p className={styles.snapshotNote}>No imported transactions found yet.</p>
       </div>
      )}
      <Link className={'overview-metric-action '+styles.cardFooterLink} href='/transactions'>Explore transactions <ArrowUpRight size={14} aria-hidden="true"/></Link>
     </article>

     <article className={styles.snapshotCard}>
      <div className={styles.snapshotHead}>
       <h2>Renewals this month</h2>
       <span className={styles.periodTag}>{finance.currentMonthShort}</span>
      </div>
      <div className={styles.snapshotBody}>
       <p className={styles.snapshotValue}>{finance.commitmentsStatus==='available'?finance.renewals.length:finance.commitmentsStatus==='plan'?'Plus':'—'}</p>
       {finance.commitmentsStatus==='available'&&finance.renewals.length>0&&(
        <ul className={styles.renewalMiniList}>
         {finance.renewals.slice(0,2).map(v=><li key={v.merchant_name+v.currency}>
          <span className={styles.renewalName}>{v.merchant_name}</span>
          <span className={styles.renewalMeta}>{v.estimated_date} · {formatCurrencyDecimal(v.amount,v.currency)}</span>
         </li>)}
        </ul>
       )}
       {finance.commitmentsStatus==='available'&&finance.renewals.length===0&&<p className={styles.snapshotNote}>No further renewals estimated from detected subscriptions.</p>}
       {finance.commitmentsStatus==='plan'&&<p className={styles.snapshotNote}>Renewal estimates are included from Personal Plus.</p>}
       {finance.commitmentsStatus==='unavailable'&&<p className={styles.snapshotNote}>Renewal estimates could not load. Refresh to retry.</p>}
      </div>
      <Link className={'overview-metric-action '+styles.cardFooterLink} href='/subscriptions'>View subscriptions <ArrowUpRight size={14} aria-hidden="true"/></Link>
     </article>
    </section>

    <section className={styles.sectionCard} aria-labelledby="latest-balances-heading">
     <div className={styles.sectionHead}>
      <div>
       <h2 id="latest-balances-heading">Latest statement balances</h2>
       <p>Closing balances from your most recent dated statements.</p>
      </div>
      <Link className={styles.subtleLink} href='/accounts'>All accounts <ArrowUpRight size={14} aria-hidden="true"/></Link>
     </div>
     {finance.accounts===null?(
      <p className={styles.listNote}>Account balances unavailable right now. Refresh to retry.</p>
     ):finance.accounts.length===0?(
      <p className={styles.listNote}>No accounts added yet. Add an account to track closing balances.</p>
     ):(
      <>
       <ul className={styles.accountList}>
        {finance.accounts.slice(0,5).map(a=>{
         const hasBalance=a.balance!==null;
         const statusText=hasBalance
          ?formatCurrencyDecimal(a.balance!,a.currency)
          :(a.unknownPeriods??0)>0?'No dated statement':'Balance pending';
         return <li key={a.id} className={styles.accountRow}>
          <Link href={'/accounts/'+a.id} className={styles.accountLink}>
           <span className={styles.accountInfo}>
            <span className={styles.accountName}>{a.name}</span>
            {hasBalance&&a.date&&<span className={styles.accountSub}>{a.date}{a.verified?' · Verified':' · Extracted'}</span>}
            {!hasBalance&&(a.missingPeriods??0)>0&&<span className={styles.accountSub}>{a.missingPeriods} {a.missingPeriods===1?'month':'months'} missing</span>}
           </span>
           <span className={styles.accountRight}>
            {hasBalance
             ?<span className={styles.accountBalance}>{statusText}</span>
             :<span className={styles.statusPill} data-tone='neutral'>{statusText}</span>}
            <ChevronRight size={15} className={styles.rowChevron} aria-hidden="true"/>
           </span>
          </Link>
         </li>;
        })}
       </ul>
       <details className={styles.footnoteDisclosure}>
        <summary><CircleHelp size={13} aria-hidden="true"/> About statement balances</summary>
        <p>Closing balances appear once the latest dated statement has a clearly extracted closing balance.{accountsWithUnknownPeriod?' “No dated statement” means usable start and end dates were not read, so the file is excluded from month coverage.':''}</p>
       </details>
      </>
     )}
    </section>

    <DashboardLive initialDocs={recent} initialJobs={jobs||[]} workspaceId={personalId}/>
   </div>

   <aside className={styles.taskRail} aria-label="Manage your finances">
    <section className={styles.railCard}>
     <h2 className={styles.railTitle}>Manage your finances</h2>
     <nav className={styles.railList} aria-label="Finance shortcuts">
      <Link className={styles.taskLink} href='/accounts'>
       <span className={styles.railIcon} aria-hidden="true"><Wallet size={17} strokeWidth={1.8}/></span>
       <span className={styles.railCopy}><strong>Accounts</strong><small>Banks, cards &amp; balances</small></span>
       <ArrowUpRight size={15} className={styles.railArrow} aria-hidden="true"/>
      </Link>
      <Link className={styles.taskLink} href='/transactions'>
       <span className={styles.railIcon} aria-hidden="true"><ArrowLeftRight size={17} strokeWidth={1.8}/></span>
       <span className={styles.railCopy}><strong>Cash flow &amp; spending</strong><small>Browse imported transactions</small></span>
       <ArrowUpRight size={15} className={styles.railArrow} aria-hidden="true"/>
      </Link>
      <Link className={styles.taskLink} href='/subscriptions'>
       <span className={styles.railIcon} aria-hidden="true"><CalendarClock size={17} strokeWidth={1.8}/></span>
       <span className={styles.railCopy}><strong>Subscriptions</strong><small>Recurring charges &amp; renewals</small></span>
       <ArrowUpRight size={15} className={styles.railArrow} aria-hidden="true"/>
      </Link>
     </nav>
    </section>
   </aside>
  </div>
 </main>;
}
