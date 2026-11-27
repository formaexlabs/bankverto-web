import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import CASettingsClient from './CASettingsClient';
import WorkspaceUpgrade from '@/app/components/WorkspaceUpgrade';
import BillingWorkbenchTabs from '@/app/components/BillingWorkbenchTabs';
import WorkbenchTabs from '@/app/components/WorkbenchTabs';
import Billing from '../billing/BillingView';
import Support from '../../support/SupportClient';

export default async function PracticeSettings({searchParams}:{searchParams:Promise<{workspaceId?:string;saved?:string;tab?:string;billingView?:string}>}){
 const s=await createClient();const {data:{user}}=await s.auth.getUser();if(!user)redirect('/login');
 const params=await searchParams;
 const requested=params.workspaceId||(await cookies()).get('bankverto_ca_workspace')?.value;
 const {data:members,error}=await s.rpc('get_user_ca_workspaces');
 if(error)return <main className="page ca-page"><h1>Settings could not load</h1><p role="alert">Refresh to try again.</p></main>;
 const member=requested?(members||[]).find((w:{workspace_id:string})=>w.workspace_id===requested):(members||[])[0];
 if(!member)return <main className="page ca-page"><h1>Choose a practice</h1><Link className="btn" href="/workspaces?choose=1">All workspaces</Link></main>;
 const {data:workspace,error:workspaceError}=await s.from('workspaces').select('owner_id,deletion_started_at').eq('id',member.workspace_id).eq('workspace_type','ca').is('deleted_at',null).maybeSingle();
 if(workspaceError||!workspace)return <main className="page ca-page"><h1>Settings could not load</h1><p role="alert">Refresh to try again.</p></main>;
 const manager=['owner','admin'].includes(member.role);
 const tab=params.tab==='support'||manager&&params.tab==='billing'?params.tab:'account';
 const tabs=manager?[['account','Practice preferences'],['billing','Plans & billing'],['support','Help & support']] as const:[['account','Practice preferences'],['support','Help & support']] as const;
 return <><WorkbenchTabs path="/ca/settings" label="Practice settings" tabs={tabs} active={tab} query={{...params,workspaceId:member.workspace_id}}/>{tab==='billing'?<><BillingWorkbenchTabs family="ca" workspaceId={member.workspace_id} active={params.billingView}/>{params.billingView==='plans'?<WorkspaceUpgrade family="ca" requestedWorkspace={member.workspace_id}/>:<Billing key={member.workspace_id}/>}</>:tab==='support'?<Support/>:<main className="shell dashboard settings-page ca-page"><CASettingsClient key={member.workspace_id} workspaceId={member.workspace_id} workspaceName={member.workspace_name} isOwner={workspace.owner_id===user.id} canManageBilling={['owner','admin'].includes(member.role)} deleting={Boolean(workspace.deletion_started_at)} saved={params.saved==='1'}/></main>}</>;
}
