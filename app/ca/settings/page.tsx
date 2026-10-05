import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import SettingsClient from '../../settings/SettingsClient';

export default async function PracticeSettings({searchParams}:{searchParams:Promise<{workspaceId?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)redirect('/login');
 const requested=(await searchParams).workspaceId||(await cookies()).get('bankverto_ca_workspace')?.value;
 const {data:members,error}=await s.rpc('get_user_ca_workspaces');
 if(error)return <main className="page ca-page"><h1>Settings could not load</h1><p role="alert">Refresh to try again.</p></main>;
 const member=requested?(members||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(members||[])[0];
 if(!member)return <main className="page ca-page"><h1>Choose a practice</h1><Link className="btn" href="/workspaces">All workspaces</Link></main>;
 return <main className="shell dashboard settings-page ca-page"><SettingsClient email={user.email||''} emailConfirmed={Boolean(user.email_confirmed_at)} createdAt={user.created_at} workspaceId={member.workspace_id} workspaceName={member.workspace_name} canManageBilling={['owner','admin'].includes(member.role)}/></main>;
}
