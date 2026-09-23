import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import DashboardLive from './DashboardLive';

export default async function Dashboard(){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
  const {data:docs}=await supabase.from('documents').select('id,original_filename,status,created_at').order('created_at',{ascending:false}).limit(10);
  const recent=docs||[];
  return <main className='shell dashboard'>
    <nav className='nav'><Link className='brand' href='/'>Bank<span>verto</span></Link><div style={{display:'flex',gap:10}}><Link className='btn' href='/analytics'>Analytics</Link><Link className='btn' href='/transactions'>Transactions</Link><Link className='btn primary' href='/upload'>Upload statement</Link></div></nav>
    <div className='topline'><div><div className='eyebrow'>Authenticated workspace</div><h1>Overview</h1></div><span className='status ok'>Database connected</span></div>
    <section className='grid grid3'><div className='card'><div className='eyebrow'>Statements</div><div className='metric'>{recent.length}</div><p className='muted'>Recent documents</p></div><div className='card'><div className='eyebrow'>Monthly quota</div><div className='metric'>5</div><p className='muted'>Uploads/month · admins unlimited</p></div><div className='card'><div className='eyebrow'>Storage</div><div className='metric'>Private</div><p className='muted'>Workspace-scoped bucket</p></div></section>
    <DashboardLive initialDocs={recent}/>
  </main>;
}