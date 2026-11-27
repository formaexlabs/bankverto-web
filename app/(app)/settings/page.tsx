import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import SettingsClient from './SettingsClient';
import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import Billing from '../billing/page';
import SupportClient from '../support/SupportClient';

export default async function SettingsPage({searchParams}:{searchParams:Promise<{tab?:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect('/login');
 const query=await searchParams,tab=query.tab==='billing'||query.tab==='support'?query.tab:'account';
 const tabs=[['account','Account & preferences'],['billing','Plans & billing'],['support','Help & support']] as const;
 return <><WorkbenchTabs path="/settings" label="Account settings" tabs={tabs} active={tab} query={query}/>{tab==='billing'?<Billing/>:tab==='support'?<SupportClient/>:<main className="shell dashboard settings-page">
  <SettingsClient
   email={user.email||''}
   emailConfirmed={Boolean(user.email_confirmed_at)}
   createdAt={user.created_at}
  />
 </main>}</>;
}
