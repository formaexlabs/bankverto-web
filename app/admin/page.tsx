import PageHeader from '@/app/components/PageHeader';
import SupportInbox from './SupportInbox';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {notFound} from 'next/navigation';

export default async function Admin(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)notFound();
 const {data:adminAllowed,error:adminError}=await supabase.rpc('is_admin');
 if(adminError||adminAllowed!==true)notFound();
 const counts=await Promise.all([
  supabase.from('profiles').select('id',{count:'exact',head:true}),
  supabase.from('documents').select('id',{count:'exact',head:true}),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('status','completed'),
  supabase.from('documents').select('id',{count:'exact',head:true}).eq('status','failed'),
  supabase.from('processing_jobs').select('id',{count:'exact',head:true}).in('status',['queued','processing','awaiting_input']),
  supabase.from('transactions').select('id',{count:'exact',head:true}),
 ]);
  const {data:requests,error:requestsError}=await supabase.from('support_requests').select('id,kind,message,status,response,created_at').order('created_at',{ascending:false}).limit(100);
 const verified=(index:number)=>{const result=counts[index];return result.error||result.count===null||!Number.isSafeInteger(result.count)||result.count<0?null:result.count};
 const stats=[['Users',verified(0)],['Documents',verified(1)],['Jobs awaiting completion',verified(4)],['Transactions',verified(5)]] as const;
 const details=[['Completed documents',verified(2)],['Failed documents',verified(3)]] as const;
 return <main className="shell dashboard admin-page">
 <PageHeader iconKey="admin"><div><h1>Admin</h1><p className="muted">Service activity and customer requests.</p></div><div className="section-actions"><Link className="btn" href="/admin/coverage">Format coverage</Link><Link className="btn" href="/admin/diagnostics">Diagnostics</Link></div></PageHeader>
 {[...stats,...details].some(([,value])=>value==null)&&<p className="status warn" role="alert">Some activity counts are unavailable. Refresh to try again.</p>}
 <section className="summary-strip admin-summary" aria-label="Platform activity">{stats.map(([label,value])=><div className="card" key={String(label)}><div className="eyebrow">{label}</div><div className="metric">{value===null?'—':value.toLocaleString('en-IN')}</div></div>)}</section>
 <details className="service-counts" open><summary>Document outcomes</summary><dl className="report-facts">{details.map(([label,value])=><div key={String(label)}><dt>{label}</dt><dd>{value??'Unavailable'}</dd></div>)}</dl></details>
 <SupportInbox items={requests||[]} loadError={Boolean(requestsError)}/></main>;
}


