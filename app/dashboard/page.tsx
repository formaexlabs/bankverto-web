import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import DashboardLive from './DashboardLive';
import AppNav from '../components/AppNav';

export default async function Dashboard(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className='shell'><h1>Sign in required</h1><Link href='/login'>Sign in</Link></main>;
 const {data:personalId}=await supabase.rpc('ensure_personal_workspace');
 if(!personalId)return <main className='shell dashboard'><AppNav/><div className='card' style={{marginTop:48}}><h1>Personal workspace unavailable</h1><p className='muted'>We could not open your workspace. Please refresh and try again.</p><Link className='btn' href='/workspaces'>View workspaces</Link></div></main>;
 const {data:docs,error:documentsError,count:documentCount}=await supabase.from('documents').select('id,original_filename,status,created_at',{count:'exact'}).eq('workspace_id',personalId).order('created_at',{ascending:false}).limit(10);
 const recent=docs||[];
 const recentIds=recent.map(doc=>doc.id);
 const {data:jobs}=recentIds.length?await supabase.from('processing_jobs').select('id,document_id,status,progress,stage,error_code,error_message').in('document_id',recentIds):{data:[]};
 const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single();
 const {data:entitlements}=await supabase.rpc('get_effective_personal_entitlements',{p_user_id:user.id});
 const {data:usage}=await supabase.rpc('get_monthly_personal_usage',{p_user_id:user.id});
 const plan=entitlements?.[0];const uploadLimit=plan?.upload_limit;const pageLimit=plan?.page_limit;
 const monthlyUploads=Number(usage?.[0]?.upload_count||0);const monthlyPages=Number(usage?.[0]?.page_count||0);
 return <main className='shell dashboard'><AppNav admin={profile?.role==='admin'} /><div className='topline'><div><div className='eyebrow'>Personal finance workspace</div><h1>Overview</h1><p className='muted'>A clear view of your statements, processing activity and monthly upload allowance.</p></div><span className='status ok'>Workspace ready</span></div><section className='overview-grid'><div className='card overview-primary'><div className='eyebrow'>Statements</div><div className='metric'>{documentsError?'—':documentCount??0}</div><p className='muted'>Documents in your private workspace.</p><Link className='btn primary small' href='/upload'>Upload statement ↗</Link></div><div className='card overview-quota'><div className='eyebrow'>{plan?.plan_code?.replace('personal_','').replaceAll('_',' ')||'Plan'} quota</div><div className='metric'>{profile?.role==='admin'?'∞':`${monthlyUploads}/${uploadLimit??'∞'}`}</div><p className='muted'>{profile?.role==='admin'?'Unlimited uploads · admin':plan?`${monthlyPages}/${pageLimit??'∞'} pages · ${monthlyUploads}/${uploadLimit??'∞'} uploads`:'Usage information unavailable'}</p>{profile?.role!=='admin'&&uploadLimit!=null&&monthlyUploads>=uploadLimit&&<Link className='btn small' href='/pricing'>View access</Link>}</div><div className='overview-storage'><span>Private by default</span><strong>Workspace-scoped document storage</strong><p>Files and processed data stay behind authenticated access boundaries.</p></div></section>{documentsError&&<p role='alert' className='status warn'>Statements could not load. Refresh to retry.</p>}<DashboardLive initialDocs={recent} initialJobs={jobs||[]} workspaceId={personalId}/></main>;
}
