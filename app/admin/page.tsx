import PageHeader from '@/app/components/PageHeader';
import SupportInbox from './SupportInbox';
import RazorpayActivation from './RazorpayActivation';
import AiBenchmark from './AiBenchmark';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {notFound} from 'next/navigation';
import AppNav from '../components/AppNav';
import {formatDateTime} from '@/lib/display-date';

export default async function Admin(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)notFound();
 const {data:adminAllowed,error:adminError}=await supabase.rpc('is_admin');
 if(adminError||adminAllowed!==true)notFound();
 const [{count:users},{count:documents},{count:completed},{count:failed},{count:queued},{count:transactions}]=await Promise.all([
  supabase.from('profiles').select('id',{count:'exact',head:true}),
  supabase.from('documents').select('id',{count:'exact',head:true}),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('status','completed'),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('status','failed'),
  supabase.from('processing_jobs').select('id',{count:'exact',head:true}).in('status',['queued','processing','awaiting_input']),
  supabase.from('transactions').select('id',{count:'exact',head:true}),
 ]);
 const {data:securitySummary,error:securitySummaryError}=await supabase.rpc('get_platform_security_summary');
 const monitoring=securitySummary&&!Array.isArray(securitySummary)&&typeof securitySummary==='object'?securitySummary as Record<string,unknown>:null;
 const securityValue=(name:string)=>typeof monitoring?.[name]==='number'?Number(monitoring[name]):null;
  const {data:requests}=await supabase.from('support_requests').select('id,kind,message,status,response,created_at').order('created_at',{ascending:false}).limit(100);
 const stats=[['Users',users],['Documents',documents],['Completed',completed],['Failed',failed],['Active jobs',queued],['Transactions',transactions]];
 return <main className="shell dashboard admin-page"><AppNav admin/>
 <PageHeader><div><h1>Admin</h1><p className="muted">Service activity and customer requests.</p></div><Link className="btn" href="/admin/coverage">Format coverage</Link></PageHeader>
 {stats.some(([,value])=>value==null)&&<p className="status warn" role="alert">Some activity counts are unavailable. Refresh to try again.</p>}
 <section className="grid grid3 admin-summary" aria-label="Platform activity">{stats.map(([label,value])=><div className="card" key={String(label)}><div className="eyebrow">{label}</div><div className="metric">{value??'—'}</div></div>)}</section>
 <section className="card" style={{marginTop:18}} aria-labelledby="security-health-title">
  <div className="section-head"><div><h2 id="security-health-title">Security event monitoring</h2><p className="muted">Metadata-only activity in the India-region database. This is not a complete copy of infrastructure-provider logs.</p></div></div>
  {securitySummaryError||!monitoring?<p role="alert" className="status warn">Security event summary is unavailable. Check database monitoring and scheduled retention.</p>:
  <div className="grid grid3">
   <div><span className="eyebrow">Recorded events</span><div className="metric">{securityValue('total_events')??'—'}</div></div>
   <div><span className="eyebrow">Last 7 days</span><div className="metric">{securityValue('recent_seven_days')??'—'}</div></div>
   <div><span className="eyebrow">Processing failures (7 days)</span><div className="metric">{securityValue('recent_processing_failures')??'—'}</div></div>
  </div>}
  {monitoring&&!securitySummaryError&&(monitoring.retention_healthy===true?
   <p className="status ok">Retention cleanup is healthy. Last successful run: {formatDateTime(String(monitoring.retention_last_success))}.</p>:
   <p className="status warn" role="alert">Retention cleanup needs attention. Check the database job: it may be missing, disabled, failing or overdue.</p>)}
  <p className="muted">Application events are retained for 190 days. This check covers the database cleanup job; provider log collection and retention must be verified separately.</p>
 </section>
 <details className="card section-space admin-diagnostics"><summary>Processing diagnostics and payment configuration</summary><AiBenchmark/><RazorpayActivation/></details>
 <SupportInbox items={requests||[]}/></main>;
}


