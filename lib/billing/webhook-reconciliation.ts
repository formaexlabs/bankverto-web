import 'server-only';
import {createServiceAdmin} from '../supabase/service-admin';

type Entity = Record<string, string | number | boolean | null>;
type VerifiedBillingEvent = {
  event_id: string;
  event_name: string;
  event_created_at: number;
  event_payload: Record<string, {entity: Entity}>;
};

/** The calling route must authenticate and minimize the original provider event. */
export async function reconcileVerifiedBillingWebhook(event: VerifiedBillingEvent) {
  const db = createServiceAdmin();
  const deadline = AbortSignal.timeout(25_000);
  let payload = event.event_payload;
  const subscription = payload.subscription?.entity;
  if (event.event_name.startsWith('subscription.') && typeof subscription?.id === 'string' && subscription.id) {
    const lookup = await db.from('subscriptions').select('plan_id,metadata')
      .eq('razorpay_subscription_id', subscription.id).abortSignal(deadline).maybeSingle();
    if (lookup.error) throw new Error('subscription_lookup_failed');
    const item = lookup.data;
    const price = item?.metadata?.billing_price;
    if (item && price && typeof price === 'object' && price.currency !== 'INR') {
      if (subscription.plan_id !== price.provider_plan_id) throw new Error('subscription_currency_plan_mismatch');
      if (event.event_name === 'subscription.charged') {
        const payment = payload.payment?.entity;
        if (payment?.currency !== price.currency || !Number.isSafeInteger(payment?.amount)
          || payment?.amount !== price.amount_minor) throw new Error('subscription_currency_amount_mismatch');
      }
      const lookup = await db.from('billing_plans').select('id,razorpay_plan_id')
        .eq('id', item.plan_id).abortSignal(deadline).single();
      const plan = lookup.data;
      if (lookup.error || !plan?.razorpay_plan_id || plan.id !== price.product_id) {
        throw new Error('subscription_product_mismatch');
      }
      // The atomic RPC maps the product via its legacy INR provider ID.
      // Keep the authenticated charge amount and currency intact.
      payload = {...payload, subscription: {entity: {
        ...subscription, plan_id: plan.razorpay_plan_id,
        bankverto_original_provider_plan_id: subscription.plan_id,
      }}};
    }
  }
  const result = await db.rpc('apply_billing_webhook', {
    p_event_id: event.event_id, p_event_name: event.event_name,
    p_created_at: event.event_created_at, p_payload: payload,
  }).abortSignal(deadline);
  if (result.error || result.data == null) throw new Error('webhook_application_failed');
  return result.data;
}
