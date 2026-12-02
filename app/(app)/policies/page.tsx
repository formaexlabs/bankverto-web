
import ActionIcon from '@/app/components/ActionIcon';
import Link from 'next/link';
import Brand from '@/app/components/Brand';
import PolicyAcceptance from '@/app/components/PolicyAcceptance';
import {createClient} from '@/lib/supabase/server';
import {TERMS_VERSION,PRIVACY_VERSION} from '@/lib/legal-policy';

const policies=[
 ['/terms','Terms & software licence (EULA)','Your account, permission to use the software and service terms.'],
 ['/privacy','Privacy policy','How your information is processed and how to exercise your rights.'],
 ['/subprocessors','Service providers','Who handles information and what to check for client records.'],
 ['/terms#refunds','Refunds & cancellation','Payment, cancellation and applicable consumer withdrawal rights.'],
 ['/cookies','Cookie Policy','Necessary cookies and browser storage.'],
 ['/contact','Contact & customer care','Support contacts, privacy requests and response times.'],
] as const;

export default async function PoliciesPage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 let acceptedAt:string|undefined;
 let unavailable=false;
 if(user){
  const {data,error}=await supabase.from('legal_acceptances').select('accepted_at')
   .eq('user_id',user.id).eq('terms_version',TERMS_VERSION)
   .eq('privacy_version',PRIVACY_VERSION).maybeSingle();
  unavailable=Boolean(error);
  acceptedAt=data?.accepted_at||undefined;
 }
 return <main className="shell legal-page">
  <nav className="nav"><Brand/><Link href={user?'/workspaces':'/login?next=/policies'}>{user?'Workspaces':'Sign in'}</Link></nav>
  <article className="card legal-card">
   <header className="policy-heading policy-directory-heading"><h1>Policies &amp; your agreement</h1><p className="muted">Review your software licence, privacy rights, provider information and customer care contacts.</p></header>
   <nav className="policy-directory" aria-label="Policies">
    {policies.map(([href,title,description])=><Link href={href} key={href}><strong>{title}</strong><span className="muted">{description}</span><span aria-hidden="true"><ActionIcon name="forward"/></span></Link>)}
   </nav>
   {user?(unavailable?<p role="alert" className="status warn">Your policy acceptance could not be loaded. Refresh this page to try again.</p>:<PolicyAcceptance acceptedAt={acceptedAt}/>):<p><Link href="/login?next=/policies">Sign in</Link> to review your recorded policy acceptance.</p>}
  </article>
 </main>;
}
