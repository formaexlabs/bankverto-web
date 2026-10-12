import PageHeader from '@/app/components/PageHeader';
import SupportInbox from './SupportInbox';
import RazorpayActivation from './RazorpayActivation';
import AiBenchmark from './AiBenchmark';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import AccessPanel from '../components/AccessPanel';
import AppNav from '../components/AppNav';

export default async function Admin(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:adminAllowed,error:adminError}=await supabase.rpc('is_admin');
 if(adminError||adminAllowed!==true)return <main className="shell dashboard"><AppNav/><PageHeader><div><h1>Administration</h1><p className="muted">Service activity and account support.</p></div></PageHeader><AccessPanel title="Admin access required" description="This area is restricted to administrators." secondary={<Link className="access-secondary" href="/workspaces">Choose a workspace</Link>}/></main>;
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
 return <main className="shell dashboard"><AppNav admin/>
 <PageHeader><div><h1>Admin</h1><p className="muted">Service activity across Bankverto. Financial records stay in their own workspaces.</p></div></PageHeader>
 <section className="grid grid3">{stats.map(([label,value])=><div className="card" key={String(label)}><div className="eyebrow">{label}</div><div className="metric">{value??0}</div></div>)}</section>
 <section className="card" style={{marginTop:18}}><div className="section-head"><div><h2>Operational notes</h2><p className="muted">This dashboard shows processing activity. It does not display statement contents.</p></div><Link className="btn" href="/admin/coverage">Format coverage</Link></div></section>
 <section className="card" style={{marginTop:18}} aria-labelledby="security-health-title">
  <div className="section-head"><div><h2 id="security-health-title">Security event monitoring</h2><p className="muted">Metadata-only activity in the India-region database. This is not a complete copy of infrastructure-provider logs.</p></div></div>
  {securitySummaryError||!monitoring?<p role="alert" className="status warn">Security event summary is unavailable. Check database monitoring and scheduled retention.</p>:
  <div className="grid grid3">
   <div><span className="eyebrow">Recorded events</span><div className="metric">{securityValue('total_events')??'—'}</div></div>
   <div><span className="eyebrow">Last 7 days</span><div className="metric">{securityValue('recent_seven_days')??'—'}</div></div>
   <div><span className="eyebrow">Processing failures (7 days)</span><div className="metric">{securityValue('recent_processing_failures')??'—'}</div></div>
  </div>}
  <p className="muted">Application event retention target: 190 days. Verify the daily database job and the separate provider logs before claiming regulatory coverage.</p>
 </section>
 <AiBenchmark/>
 <RazorpayActivation/>
 <SupportInbox items={requests||[]}/></main>;
}


