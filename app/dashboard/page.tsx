import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import DashboardLive from './DashboardLive';

export default async function Dashboard(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
 const {data:docs}=await supabase.from('documents').select('id,original_filename,status,created_at').order('created_at',{ascending:false}).limit(10);
 const recent=docs||[];
 const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single();
 const {data:entitlements}=await supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id});
 const {data:usage}=await supabase.rpc('get_monthly_personal_usage',{p_user_id:user.id});
 const plan=entitlements?.[0];const uploadLimit=plan?.upload_limit??5;const pageLimit=plan?.page_limit??500;
 const monthlyUploads=Number(usage?.[0]?.upload_count||0);const monthlyPages=Number(usage?.[0]?.page_count||0);
 return <main className='shell dashboard'><nav className='nav'><Link className='brand' href='/'>Bank<span>verto</span></Link><div style={{display:'flex',gap:10,flexWrap:'wrap'}}><Link className='btn' href='/pricing'>Pricing</Link><Link className='btn' href='/ca/clients'>CA Clients</Link><Link className='btn' href='/ca/documents'>CA Documents</Link><Link className='btn' href='/ca/review'>CA Review</Link><Link className='btn' href='/ca/requests'>CA Requests</Link><Link className='btn' href='/ca/billing'>CA Billing</Link><Link className='btn' href='/analytics'>Analytics</Link><Link className='btn' href='/assistant'>Money Assistant</Link><Link className='btn' href='/transactions'>Transactions</Link>{profile?.role==='admin'&&<Link className='btn' href='/admin'>Admin</Link>}<Link className='btn primary' href='/upload'>Upload statement</Link></div></nav><div className='topline'><div><div className='eyebrow'>Authenticated workspace</div><h1>Overview</h1></div><span className='status ok'>Database connected</span></div><section className='grid grid3'><div className='card'><div className='eyebrow'>Statements</div><div className='metric'>{recent.length}</div><p className='muted'>Recent documents</p></div><div className='card'><div className='eyebrow'>{plan?.name||'Free'} quota</div><div className='metric'>{profile?.role==='admin'?'∞':`${monthlyUploads??0}/${uploadLimit}`}</div><p className='muted'>{profile?.role==='admin'?'Unlimited uploads · admin':`${monthlyPages}/${pageLimit} pages · ${monthlyUploads}/${uploadLimit} uploads`}</p></div><div className='card'><div className='eyebrow'>Storage</div><div className='metric'>Private</div><p className='muted'>Workspace-scoped bucket</p></div></section><DashboardLive initialDocs={recent}/></main>;
}