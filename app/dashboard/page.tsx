
import ActionIcon from '@/app/components/ActionIcon';
import PageHeader from '@/app/components/PageHeader';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import DashboardLive from './DashboardLive';

function nextMonthlyResetLabel(now=new Date()){
 const reset=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1));
 return reset.toLocaleDateString('en-IN',{month:'short',day:'numeric',timeZone:'Asia/Kolkata'})+' at 05:30 IST';
}

export default async function Dashboard(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;

 const {data:personalId}=await supabase.rpc('ensure_personal_workspace');
 if(!personalId)return <main className='shell dashboard'><div className='card' style={{marginTop:48}}><h1>Personal workspace unavailable</h1><p className='muted'>We could not open your workspace. Please refresh and try again.</p><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;

 const [{data:docs,error:documentsError,count:documentCount},{data:adminAllowed},{data:entitlements,error:planError},{data:usage,error:usageError},{count:reviewCount,error:reviewError},{count:processingCount,error:processingError},{count:issueCount,error:issueError}]=await Promise.all([
  supabase.from('documents').select('id,original_filename,status,created_at',{count:'exact'}).eq('workspace_id',personalId).order('created_at',{ascending:false}).limit(10),
  supabase.rpc('is_admin'),
  supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id}),
  supabase.rpc('get_monthly_personal_usage',{p_user_id:user.id}),
  supabase.from('transactions').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).eq('review_required',true),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).in('status',['uploaded','queued','processing']),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).in('status',['failed','awaiting_input','partial'])
 ]);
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

 return <main className='shell dashboard dashboard-brutalist'>
  
  <PageHeader iconKey="overview">
   <div className='workbench-title'><span className='workbench-kicker'>PERSONAL FINANCE / WORKSPACE</span><h1>Overview</h1><p className='muted'>Your financial records, processing progress and anything that needs your attention.</p></div>
   
  </PageHeader>
  <section className='overview-summary'>
   <article className='overview-ingest'><div><span className='workbench-kicker workbench-kicker-inverse'>YOUR NEXT STEP</span><h2>Give every statement a place.</h2><p>Import a statement, review its transactions and follow its progress from one workspace.</p></div><Link className='btn primary' href='/upload'>Upload statement <ActionIcon name="external"/></Link></article>
   <article className='overview-metric'><span className='eyebrow'>Statements</span><div className='metric'>{documentsError?'—':documentCount??0}</div><Link className='overview-metric-action' href='/statements'>All statements <ActionIcon name="external"/></Link></article>
   <article className='overview-metric quota-metric'>
    <span className='eyebrow'>Monthly uploads</span>
    <div className='metric'>{adminAllowed===true?'∞':plan&&!usageError&&!planError?`${monthlyUploads}/${uploadLimit??'∞'}`:'—'}</div>
    <p className='muted'>{adminAllowed===true?'Unlimited uploads':plan&&!usageError&&!planError?`${monthlyPages}/${pageLimit??'∞'} pages used · Resets ${resetLabel}`:'Usage information unavailable'}</p>
    {adminAllowed!==true&&plan&&!usageError&&!planError&&uploadLimit!=null&&monthlyUploads>=uploadLimit&&<Link className='overview-metric-action' href='/billing'>View usage <ActionIcon name="external"/></Link>}
   </article>
   <article className='overview-metric'><span className='eyebrow'>In pipeline</span><div className='metric'>{activeJobs??'—'}</div><Link className='overview-metric-action' href='/statements'>View processing <ActionIcon name="external"/></Link></article>
   <article className='overview-metric'><span className='eyebrow'>Needs attention</span><div className='metric'>{attention??'—'}</div><p className='muted'>{processingIssues===null?'Statement status unavailable':`${processingIssues} statement ${processingIssues===1?'issue':'issues'}`} · {reviewError?'Review status unavailable':`${reviewCount??0} ${(reviewCount??0)===1?'transaction':'transactions'} to review`}</p>{!reviewError&&(reviewCount??0)>0&&<Link className='overview-metric-action' href='/transactions?review=1'>Review transactions <ActionIcon name="external"/></Link>}{!issueError&&(issueCount??0)>0&&<Link className='overview-metric-action' href='/statements'>Review statement issues <ActionIcon name="external"/></Link>}</article>
  </section>
  {documentsError&&<p role='alert' className='status warn'>Statements could not load. Refresh to retry.</p>}
  {(processingError||issueError||reviewError||planError||usageError)&&<p role='status' className='status warn'>Some workspace or plan counts are unavailable. Refresh to try again; missing counts are shown as a dash.</p>}
  <DashboardLive initialDocs={recent} initialJobs={jobs||[]} workspaceId={personalId}/>
 </main>;
}
