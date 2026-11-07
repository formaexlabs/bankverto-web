import PageHeader from '@/app/components/PageHeader';
import RazorpayActivation from '../RazorpayActivation';
import AiBenchmark from '../AiBenchmark';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {notFound} from 'next/navigation';
import {formatDateTime} from '@/lib/display-date';

export default async function Diagnostics(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)notFound();
 const {data:adminAllowed,error:adminError}=await supabase.rpc('is_admin');
 if(adminError||adminAllowed!==true)notFound();
 const {data:securitySummary,error:securitySummaryError}=await supabase.rpc('get_platform_security_summary');
 const monitoring=securitySummary&&!Array.isArray(securitySummary)&&typeof securitySummary==='object'?securitySummary as Record<string,unknown>:null;
 const securityValue=(name:string)=>typeof monitoring?.[name]==='number'?Number(monitoring[name]):null;

 return <main className="shell dashboard admin-page admin-diagnostics-page">
  <PageHeader iconKey="admin"><div><h1>Service diagnostics</h1><p className="muted">Security monitoring, processing checks and payment configuration.</p></div><Link className="btn" href="/admin">Back to Admin</Link></PageHeader>
 <section className="card" aria-labelledby="security-health-title">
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
 <AiBenchmark/><RazorpayActivation/>

 </main>;
}
