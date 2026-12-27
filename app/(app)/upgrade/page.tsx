import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { loadBillingCatalog, loadPaygBalance } from '@/lib/billing-catalog';
import { OPEN_SUBSCRIPTION_STATUSES, checkoutState, isExpiredGrant, isUncompletedCheckout } from '@/lib/checkout-state';
import UpgradeClient, { type HeldSubscription } from './UpgradeClient';

export const dynamic = 'force-dynamic';

export default async function PersonalUpgradePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [entitlements, open, catalog, personalWs] = await Promise.all([
    supabase.rpc('get_effective_personal_entitlements', { p_user_id: user.id }),
    supabase
      .from('subscriptions')
      .select('status,razorpay_subscription_id,current_period_start,current_period_end,cancel_at_period_end,metadata,billing_plans(code,name)')
      .eq('user_id', user.id)
      .is('workspace_id', null)
      .in('status', OPEN_SUBSCRIPTION_STATUSES)
      .order('created_at', { ascending: false }),
    loadBillingCatalog(supabase, { family: 'personal' }),
    supabase
      .from('workspaces')
      .select('id')
      .eq('owner_id', user.id)
      .eq('workspace_type', 'personal')
      .is('deleted_at', null)
      .order('created_at')
      .limit(1)
      .maybeSingle(),
  ]);

  const workspaceId = personalWs.data?.id ?? null;
  const paygBalance = await loadPaygBalance(supabase, workspaceId);

  const rows = (open.data || []).filter((row) => !isExpiredGrant(row));
  const planOf = (row: (typeof rows)[number]) =>
    (Array.isArray(row.billing_plans) ? row.billing_plans[0] : row.billing_plans) as { code?: string; name?: string } | null;
  const paid = rows.find((row) => !isUncompletedCheckout(row));
  const unpaid = rows.find((row) => row.status === 'created');
  const held: HeldSubscription | null = paid
    ? { state: checkoutState(paid), planCode: planOf(paid)?.code || '', planName: planOf(paid)?.name || 'another plan', periodEnd: paid.current_period_end }
    : null;

  return (
    <UpgradeClient
      plans={catalog.plans}
      packs={catalog.packs}
      catalogError={catalog.error}
      workspaceId={workspaceId}
      paygBalance={paygBalance}
      currentCode={entitlements.data?.[0]?.plan_code ?? null}
      held={held}
      resumeCode={unpaid ? planOf(unpaid)?.code ?? null : null}
    />
  );
}
