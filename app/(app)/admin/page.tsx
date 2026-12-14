import PageHeader from '@/app/components/PageHeader';
import AdminQuotaReset from './AdminQuotaReset';
import SupportInbox from './SupportInbox';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {notFound} from 'next/navigation';
import styles from './AdminWorkspace.module.css';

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
 const metrics=[
  ['Users',verified(0)],
  ['Documents',verified(1)],
  ['Jobs awaiting completion',verified(4)],
  ['Transactions',verified(5)],
  ['Completed documents',verified(2)],
  ['Failed documents',verified(3)],
 ] as const;
 return <main className={`shell dashboard admin-page ${styles.adminPage}`}>
  <PageHeader iconKey="admin"><div><h1>Admin</h1><p className="muted">Service activity and customer requests.</p></div><div className={`section-actions ${styles.pageActions}`}><Link className="btn" href="/admin/coverage">Format coverage</Link><Link className="btn" href="/admin/diagnostics">Diagnostics</Link></div></PageHeader>
  {metrics.some(([,value])=>value===null)&&<p className={`status warn ${styles.countWarning}`} role="alert">Some activity counts are unavailable. Refresh to try again.</p>}
  <section className={styles.activitySurface} aria-labelledby="admin-activity-heading">
   <div className={styles.activityHeading}><div><p className="eyebrow">Platform overview</p><h2 id="admin-activity-heading">Activity counts</h2></div><p>Current snapshot from platform records.</p></div>
   <dl className={styles.metricGrid}>
    {metrics.map(([label,value])=><div className={styles.metric} key={label}><dt>{label}</dt><dd>{value===null?'Unavailable':value.toLocaleString('en-IN')}</dd></div>)}
   </dl>
  </section>
  <AdminQuotaReset/>
  <SupportInbox items={requests||[]} loadError={Boolean(requestsError)}/>
 </main>;
}
