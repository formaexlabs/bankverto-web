import SupportInbox from './SupportInbox';
import RazorpayActivation from './RazorpayActivation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import AppNav from '../components/AppNav';

export default async function Admin(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single();
 if(profile?.role!=='admin')return <main className="shell"><AppNav/><div className="card" style={{marginTop:48}}><h1>Admin access required</h1><p className="muted">This area is restricted to administrators.</p><Link className="btn" href="/dashboard">Back to dashboard</Link></div></main>;
 const [{count:users},{count:documents},{count:completed},{count:failed},{count:queued},{count:transactions}]=await Promise.all([
  supabase.from('profiles').select('id',{count:'exact',head:true}),
  supabase.from('documents').select('id',{count:'exact',head:true}),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('status','completed'),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('status','failed'),
  supabase.from('processing_jobs').select('id',{count:'exact',head:true}).in('status',['queued','processing','awaiting_input']),
  supabase.from('transactions').select('id',{count:'exact',head:true}),
 ]);
 const {data:requests}=await supabase.from('support_requests').select('id,kind,message,status,response,created_at').order('created_at',{ascending:false}).limit(100);
 const stats=[['Users',users],['Documents',documents],['Completed',completed],['Failed',failed],['Active jobs',queued],['Transactions',transactions]];
 return <main className="shell dashboard"><AppNav admin/>
 <div className="topline"><div><div className="eyebrow">Operations</div><h1>Admin</h1><p className="muted">System-level operational counters. Financial records remain workspace-scoped.</p></div></div>
 <section className="grid grid3">{stats.map(([label,value])=><div className="card" key={String(label)}><div className="eyebrow">{label}</div><div className="metric">{value??0}</div></div>)}</section>
 <section className="card" style={{marginTop:18}}><h2>Operational notes</h2><p className="muted">Processing uses the private Supabase storage bucket and the authenticated processing service. No statement contents are exposed on this dashboard.</p></section>
 <RazorpayActivation/>
 <SupportInbox items={requests||[]}/></main>;
}
