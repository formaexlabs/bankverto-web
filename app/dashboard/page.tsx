import PageHeader from '@/app/components/PageHeader';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import DashboardLive from './DashboardLive';
import AppNav from '../components/AppNav';

function nextMonthlyResetLabel(now=new Date()){
 const reset=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1));
 return reset.toLocaleDateString('en-IN',{month:'short',day:'numeric',timeZone:'Asia/Kolkata'})+' at 05:30 IST';
}

export default async function Dashboard(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;

 const {data:personalId}=await supabase.rpc('ensure_personal_workspace');
 if(!personalId)return <main className='shell dashboard'><AppNav/><div className='card' style={{marginTop:48}}><h1>Personal workspace unavailable</h1><p className='muted'>We could not open your workspace. Please refresh and try again.</p><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;

 const [{data:docs,error:documentsError,count:documentCount},{data:adminAllowed},{data:entitlements},{data:usage},{count:reviewCount,error:reviewError}]=await Promise.all([
  supabase.from('documents').select('id,original_filename,status,created_at',{count:'exact'}).eq('workspace_id',personalId).order('created_at',{ascending:false}).limit(10),
  supabase.rpc('is_admin'),
  supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id}),
  supabase.rpc('get_monthly_personal_usage',{p_user_id:user.id}),
  supabase.from('transactions').select('id',{count:'exact',head:true}).eq('workspace_id',personalId).eq('review_required',true)
 ]);
 const recent=docs||[];
 const recentIds=recent.map(doc=>doc.id);
 const {data:jobs}=recentIds.length?await supabase.from('processing_jobs').select('id,document_id,status,progress,stage,attempts,continuations,started_at,updated_at,error_code,error_message,enrichment_completed_rows,enrichment_total_rows').in('document_id',recentIds):{data:[]};

 const plan=entitlements?.[0];
 const uploadLimit=plan?.upload_limit;
 const pageLimit=plan?.page_limit;
 const monthlyUploads=Number(usage?.[0]?.upload_count||0);
 const monthlyPages=Number(usage?.[0]?.page_count||0);
 const processingIssues=recent.filter(doc=>['failed','awaiting_input'].includes(doc.status)).length;
 const attention=reviewError?null:processingIssues+(reviewCount??0);
 const activeJobs=(jobs||[]).filter(job=>['queued','processing'].includes(job.status)).length;
 const resetLabel=nextMonthlyResetLabel();

 return <main className='shell dashboard dashboard-brutalist'>
  <AppNav/>
  <PageHeader>
   <div><h1>Overview</h1><p className='muted'>Your statements, processing progress and monthly allowance.</p></div>
   
  </PageHeader>
  <section className='overview-summary'>
   <article className='overview-ingest'><div><h2>Add your next statement</h2><p>Upload a statement and check its progress here.</p></div><Link className='btn primary' href='/upload'>Upload statement ↗</Link></article>
   <article className='overview-metric'><span className='eyebrow'>Statements</span><div className='metric'>{documentsError?'—':documentCount??0}</div></article>
   <article className='overview-metric quota-metric'>
    <span className='eyebrow'>Monthly uploads</span>
    <div className='metric'>{adminAllowed===true?'∞':`${monthlyUploads}/${uploadLimit??'∞'}`}</div>
    <p className='muted'>{adminAllowed===true?'Unlimited uploads':plan?`${monthlyPages}/${pageLimit??'∞'} pages used · Resets ${resetLabel}`:'Usage information unavailable'}</p>
    {adminAllowed!==true&&uploadLimit!=null&&monthlyUploads>=uploadLimit&&<Link className='btn small' href='/billing'>View usage</Link>}
   </article>
   <article className='overview-metric'><span className='eyebrow'>Processing</span><div className='metric'>{activeJobs}</div></article>
   <article className='overview-metric'><span className='eyebrow'>Needs attention</span><div className='metric'>{attention??'—'}</div><p className='muted'>{processingIssues} statement {processingIssues===1?'issue':'issues'} · {reviewError?'Review status unavailable':`${reviewCount??0} ${(reviewCount??0)===1?'transaction':'transactions'} to review`}</p>{!reviewError&&(reviewCount??0)>0&&<Link className='btn small' href='/transactions?review=1'>Review transactions</Link>}</article>
  </section>
  <p className='usage-footnote quota-retention-note'>Deleting a statement does not restore the monthly upload or page allowance. <Link href='/billing'>Usage details</Link></p>
  {documentsError&&<p role='alert' className='status warn'>Statements could not load. Refresh to retry.</p>}
  <DashboardLive initialDocs={recent} initialJobs={jobs||[]} workspaceId={personalId}/>
 </main>;
}
