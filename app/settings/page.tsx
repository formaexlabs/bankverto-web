import {TERMS_VERSION} from '@/lib/legal-policy';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import SettingsClient from './SettingsClient';

export default async function SettingsPage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 const {data:acceptance}=await supabase.from('legal_acceptances').select('accepted_at').eq('user_id',user.id).eq('terms_version',TERMS_VERSION).maybeSingle();
 return <main className="shell dashboard settings-page">
  <SettingsClient
   email={user.email||''}
   emailConfirmed={Boolean(user.email_confirmed_at)}
   createdAt={user.created_at}
   policyAcceptedAt={acceptance?.accepted_at}
  />
 </main>;
}
