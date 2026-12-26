import { redirect } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import SettingsClient from './SettingsClient';
import SettingsTabs, { type SettingsTabKey } from '@/app/components/SettingsTabs';
import WorkspaceUpgrade from '@/app/components/WorkspaceUpgrade';
import BillingWorkbenchTabs from '@/app/components/BillingWorkbenchTabs';
import Billing from '../billing/BillingView';
import SupportClient from '../support/SupportClient';
import layoutStyles from '@/app/components/SettingsLayout.module.css';

const PERSONAL_TABS: readonly (readonly [SettingsTabKey, string])[] = [
  ['general', 'General'],
  ['billing', 'Plans & billing'],
  ['security', 'Security'],
  ['support', 'Support'],
];

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; billingView?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const query = await searchParams;
  const tab: SettingsTabKey =
    query.tab === 'billing' || query.tab === 'security' || query.tab === 'support'
      ? query.tab
      : 'general';

  return (
    <div className={layoutStyles.root}>
      <header className={layoutStyles.header}>
        <span className={layoutStyles.headerIcon} aria-hidden="true">
          <SlidersHorizontal size={20} strokeWidth={1.9} />
        </span>
        <div className={layoutStyles.headerText}>
          <h1 className={layoutStyles.title}>Settings</h1>
          <p className={layoutStyles.subtitle}>Account, appearance, billing, and security.</p>
        </div>
      </header>

      <SettingsTabs
        label="Account settings"
        path="/settings"
        tabs={PERSONAL_TABS}
        active={tab}
        query={query}
        layoutId="personal-settings-tab-thumb"
      />

      <div className={`${layoutStyles.content} ${tab === 'billing' || tab === 'support' ? layoutStyles.embedded : ''}`}>
        {tab === 'billing' ? (
          <>
            <BillingWorkbenchTabs family="personal" active={query.billingView} />
            {query.billingView === 'plans' ? <WorkspaceUpgrade family="personal" /> : <Billing />}
          </>
        ) : tab === 'support' ? (
          <SupportClient />
        ) : (
          <SettingsClient
            section={tab === 'security' ? 'security' : 'general'}
            email={user.email || ''}
            emailConfirmed={Boolean(user.email_confirmed_at)}
            createdAt={user.created_at}
          />
        )}
      </div>
    </div>
  );
}
