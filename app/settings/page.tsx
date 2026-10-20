import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import SettingsClient from './SettingsClient';
import PolicyAcceptance from '@/app/components/PolicyAcceptance';
import {TERMS_VERSION,PRIVACY_VERSION} from '@/lib/legal-policy';

export default async function SettingsPage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 const {data:acceptance}=await supabase.from('legal_acceptances').select('accepted_at').eq('user_id',user.id).eq('terms_version',TERMS_VERSION).eq('privacy_version',PRIVACY_VERSION).maybeSingle();
 return <main className="shell dashboard settings-page">
  <SettingsClient
   email={user.email||''}
   emailConfirmed={Boolean(user.email_confirmed_at)}
   createdAt={user.created_at}
   policyNotice={!acceptance?<section className="card settings-policy-notice" aria-label="Updated legal policies"><PolicyAcceptance/></section>:null}
  />
 </main>;
}
