import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { SlidersHorizontal } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import CASettingsClient from './CASettingsClient';
import SettingsTabs, { type SettingsTabKey } from '@/app/components/SettingsTabs';
import WorkspaceUpgrade from '@/app/components/WorkspaceUpgrade';
import BillingWorkbenchTabs from '@/app/components/BillingWorkbenchTabs';
import Billing from '../billing/BillingView';
import Support from '../../support/SupportClient';
import layoutStyles from '@/app/components/SettingsLayout.module.css';

export default async function PracticeSettings({
  searchParams,
}: {
  searchParams: Promise<{ workspaceId?: string; saved?: string; tab?: string; billingView?: string }>;
}) {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) redirect('/login');

  const params = await searchParams;
  const requested = params.workspaceId || (await cookies()).get('bankverto_ca_workspace')?.value;
  const { data: members, error } = await s.rpc('get_user_ca_workspaces');
  if (error) {
    return (
      <main className="page ca-page">
        <h1>Settings could not load</h1>
        <p role="alert">Refresh to try again.</p>
      </main>
    );
  }

  const member = requested
    ? (members || []).find((w: { workspace_id: string }) => w.workspace_id === requested)
    : (members || [])[0];
  if (!member) {
    return (
      <main className="page ca-page">
        <h1>Choose a practice</h1>
        <Link className="btn" href="/workspaces?choose=1">
          All workspaces
        </Link>
      </main>
    );
  }

  const { data: workspace, error: workspaceError } = await s
    .from('workspaces')
    .select('owner_id,deletion_started_at')
    .eq('id', member.workspace_id)
    .eq('workspace_type', 'ca')
    .is('deleted_at', null)
    .maybeSingle();
  if (workspaceError || !workspace) {
    return (
      <main className="page ca-page">
        <h1>Settings could not load</h1>
        <p role="alert">Refresh to try again.</p>
      </main>
    );
  }

  const manager = ['owner', 'admin'].includes(member.role);
  const tab: SettingsTabKey =
    params.tab === 'security' || params.tab === 'support' || (manager && params.tab === 'billing')
      ? params.tab
      : 'general';

  const tabs: readonly (readonly [SettingsTabKey, string])[] = manager
    ? [
        ['general', 'General'],
        ['billing', 'Plans & billing'],
        ['security', 'Security'],
        ['support', 'Support'],
      ]
    : [
        ['general', 'General'],
        ['security', 'Security'],
        ['support', 'Support'],
      ];

  return (
    <div className={`${layoutStyles.root} ${layoutStyles.ca}`}>
      <header className={layoutStyles.header}>
        <span className={layoutStyles.headerIcon} aria-hidden="true">
          <SlidersHorizontal size={20} strokeWidth={1.9} />
        </span>
        <div className={layoutStyles.headerText}>
          <h1 className={layoutStyles.title}>Workspace settings</h1>
          <p className={layoutStyles.subtitle}>{member.workspace_name}</p>
        </div>
      </header>

      <SettingsTabs
        label="Practice settings"
        path="/ca/settings"
        tabs={tabs}
        active={tab}
        query={{ ...params, workspaceId: member.workspace_id }}
        layoutId="ca-settings-tab-thumb"
      />

      <div className={`${layoutStyles.content} ${tab === 'billing' || tab === 'support' ? layoutStyles.embedded : ''}`}>
        {tab === 'billing' ? (
          <>
            <BillingWorkbenchTabs family="ca" workspaceId={member.workspace_id} active={params.billingView} />
            {params.billingView === 'plans' ? (
              <WorkspaceUpgrade family="ca" requestedWorkspace={member.workspace_id} />
            ) : (
              <Billing key={member.workspace_id} />
            )}
          </>
        ) : tab === 'support' ? (
          <Support />
        ) : (
          <CASettingsClient
            key={member.workspace_id}
            section={tab === 'security' ? 'security' : 'general'}
            workspaceId={member.workspace_id}
            workspaceName={member.workspace_name}
            isOwner={workspace.owner_id === user.id}
            deleting={Boolean(workspace.deletion_started_at)}
            saved={params.saved === '1'}
          />
        )}
      </div>
    </div>
  );
}
