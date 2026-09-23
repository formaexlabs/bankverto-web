import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';

export default async function Admin(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="shell"><h1>Sign in required</h1><Link href="/login">Sign in</Link></main>;
 const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single();
 if(profile?.role!=='admin')return <main className="shell"><nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link></nav><div className="card"><h1>Admin access required</h1><p className="muted">This area is restricted to administrators.</p><Link className="btn" href="/dashboard">Back to dashboard</Link></div></main>;
 const [{count:users},{count:documents},{count:completed},{count:failed},{count:queued},{count:transactions}]=await Promise.all([
  supabase.from('profiles').select('id',{count:'exact',head:true}),
  supabase.from('documents').select('id',{count:'exact',head:true}),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('status','completed'),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('status','failed'),
  supabase.from('processing_jobs').select('id',{count:'exact',head:true}).in('status',['queued','processing','awaiting_input']),
  supabase.from('transactions').select('id',{count:'exact',head:true}),
 ]);
 const stats=[['Users',users],['Documents',documents],['Completed',completed],['Failed',failed],['Active jobs',queued],['Transactions',transactions]];
 return <main className="shell dashboard"><nav className="nav"><Link className="brand" href="/">Bank<span>verto</span></Link><div style={{display:'flex',gap:10}}><Link className="btn" href="/dashboard">Dashboard</Link><Link className="btn" href="/transactions">Transactions</Link></div></nav>
 <div className="topline"><div><div className="eyebrow">Operations</div><h1>Admin</h1><p className="muted">System-level operational counters. Financial records remain workspace-scoped.</p></div></div>
 <section className="grid grid3">{stats.map(([label,value])=><div className="card" key={String(label)}><div className="eyebrow">{label}</div><div className="metric">{value??0}</div></div>)}</section>
 <section className="card" style={{marginTop:18}}><h2>Operational notes</h2><p className="muted">Processing uses the private Supabase storage bucket and the authenticated processing service. No statement contents are exposed on this dashboard.</p></section>
 </main>;
}