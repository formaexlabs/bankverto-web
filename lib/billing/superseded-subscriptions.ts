import 'server-only';
import {fetchRazorpaySubscription,razorpayCancelSubscription} from '../razorpay';
import {createServiceAdmin} from '../supabase/service-admin';

const ENDED=['cancelled','completed','expired'];

/**
 * Stops provider billing for subscriptions the database has replaced in the same scope.
 * Throws on any failure so the webhook is retried; a missed cancellation means double billing.
 */
export async function releaseSupersededSubscriptions(providerSubscriptionId: string) {
  const db = createServiceAdmin();
  const deadline = AbortSignal.timeout(25_000);
  const source = await db.from('subscriptions').select('user_id,workspace_id')
    .eq('razorpay_subscription_id', providerSubscriptionId).abortSignal(deadline).maybeSingle();
  if (source.error) throw new Error('subscription_lookup_failed');
  if (!source.data) return;

  const query = db.from('subscriptions').select('id,razorpay_subscription_id,metadata')
    .eq('metadata->>provider_cancel', 'required');
  const stale = await (source.data.workspace_id
    ? query.eq('workspace_id', source.data.workspace_id)
    : query.eq('user_id', source.data.user_id).is('workspace_id', null)).abortSignal(deadline);
  if (stale.error) throw new Error('superseded_lookup_failed');

  for (const row of stale.data ?? []) {
    if (row.razorpay_subscription_id) {
      const remote = await fetchRazorpaySubscription(row.razorpay_subscription_id);
      if (!ENDED.includes(remote?.status)) {
        await razorpayCancelSubscription(row.razorpay_subscription_id, {atCycleEnd: false});
      }
    }
    const {provider_cancel: _done, ...metadata} = row.metadata ?? {};
    const update = await db.from('subscriptions').update({metadata}).eq('id', row.id).abortSignal(deadline);
    if (update.error) throw new Error('superseded_update_failed');
  }
}
