import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import DashboardLive from './DashboardLive';
import AppNav from '../components/AppNav';

function nextMonthlyResetLabel(now=new Date()){
 const reset=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1));
 return reset.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
}

export default async function Dashboard(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;

 const {data:personalId}=await supabase.rpc('ensure_personal_workspace');
 if(!personalId)return <main className='shell dashboard'><AppNav/><div className='card' style={{marginTop:48}}><h1>Personal workspace unavailable</h1><p className='muted'>We could not open your workspace. Please refresh and try again.</p><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;

 const {data:docs,error:documentsError,count:documentCount}=await supabase.from('documents').select('id,original_filename,status,created_at',{count:'exact'}).eq('workspace_id',personalId).order('created_at',{ascending:false}).limit(10);
 const recent=docs||[];
 const recentIds=recent.map(doc=>doc.id);
 const {data:jobs}=recentIds.length?await supabase.from('processing_jobs').select('id,document_id,status,progress,stage,attempts,continuations,started_at,updated_at,error_code,error_message').in('document_id',recentIds):{data:[]};
 const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single();
 const {data:entitlements}=await supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id});
 const {data:usage}=await supabase.rpc('get_monthly_personal_usage',{p_user_id:user.id});

 const plan=entitlements?.[0];
 const uploadLimit=plan?.upload_limit;
 const pageLimit=plan?.page_limit;
 const monthlyUploads=Number(usage?.[0]?.upload_count||0);
 const monthlyPages=Number(usage?.[0]?.page_count||0);
 const attention=recent.filter(doc=>['failed','awaiting_input'].includes(doc.status)).length;
 const activeJobs=(jobs||[]).filter(job=>['queued','processing'].includes(job.status)).length;
 const resetLabel=nextMonthlyResetLabel();

 return <main className='shell dashboard dashboard-brutalist'>
  <AppNav admin={profile?.role==='admin'}/>
  <div className='topline'>
   <div><div className='eyebrow'>PERSONAL FINANCE / CONTROL ROOM</div><h1>Overview</h1><p className='muted'>Statements, processing activity and workspace capacity in one operating surface.</p></div>
   <span className='status ok'>Workspace ready</span>
  </div>
  <section className='overview-bento'>
   <article className='overview-ingest'><div><span className='eyebrow'>STATEMENT INGESTION</span><h2>Turn source files into reviewable financial data.</h2><p>Upload a statement, preserve the source evidence and follow processing without leaving the workspace.</p></div><Link className='btn inverse' href='/upload'>Upload statement ↗</Link></article>
   <article className='card bento-metric'><span className='eyebrow'>STATEMENTS</span><div className='metric'>{documentsError?'—':documentCount??0}</div><p className='muted'>Documents retained in your private workspace.</p></article>
   <article className='card bento-metric quota-metric'>
    <span className='eyebrow'>{plan?.plan_code?.replace('personal_','').replaceAll('_',' ')||'PLAN'} / MONTHLY QUOTA</span>
    <div className='metric'>{profile?.role==='admin'?'∞':`${monthlyUploads}/${uploadLimit??'∞'}`}</div>
    <p className='muted'>{profile?.role==='admin'?'Unlimited uploads · admin':plan?`${monthlyPages}/${pageLimit??'∞'} pages used this month · Resets ${resetLabel} (UTC)`:'Usage information unavailable'}</p>
    {plan?.plan_code==='personal_free'&&<small className='muted quota-retention-note'>Free uploads are shared across your free Personal and CA workspaces.</small>}
    {profile?.role!=='admin'&&plan&&<small className='muted quota-retention-note'>Deleting a statement does not restore this month&apos;s upload or page allowance.</small>}
    {profile?.role!=='admin'&&uploadLimit!=null&&monthlyUploads>=uploadLimit&&<Link className='btn small' href='/pricing'>View access</Link>}
   </article>
   <article className='card bento-metric'><span className='eyebrow'>PROCESSING</span><div className='metric'>{activeJobs}</div><p className='muted'>Statements currently queued or processing.</p></article>
   <article className='card bento-metric'><span className='eyebrow'>ATTENTION</span><div className='metric'>{attention}</div><p className='muted'>Recent statements that need input or retry.</p></article>
  </section>
  {documentsError&&<p role='alert' className='status warn'>Statements could not load. Refresh to retry.</p>}
  <DashboardLive initialDocs={recent} initialJobs={jobs||[]} workspaceId={personalId}/>
 </main>;
}

