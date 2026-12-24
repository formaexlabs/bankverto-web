import {scheduleTransactionalMail} from '@/lib/transactional-mail';
import { NextResponse } from 'next/server';
import { verifyRazorpayWebhook } from '@/lib/razorpay';
import { isRecord } from '@/lib/request-validation';
import {serviceAdminConfigured} from '@/lib/supabase/service-admin';
import {reconcileVerifiedBillingWebhook} from '@/lib/billing/webhook-reconciliation';
import {releaseSupersededSubscriptions,scheduleProviderCancelDrain} from '@/lib/billing/superseded-subscriptions';
import {
  readBoundedRequestBody,
  RequestBodyTooLarge,
} from '@/lib/request-body';

const WEBHOOK_MAX_BYTES = 1_000_000;

type RazorpayEvent = {
  event: string;
  created_at: number;
  payload: Record<string, unknown>;
};

// Keep only the fields used by the reconciliation RPC.
// Provider contact, card and bank metadata should not enter durable receipts.
const reconciliationFields = {
  subscription: ['id', 'plan_id', 'current_start', 'current_end', 'cancel_at_cycle_end', 'customer_id'],
  payment: ['id', 'order_id', 'status', 'amount', 'currency', 'amount_refunded'],
  order: ['id', 'currency', 'amount_paid'],
  refund: ['id', 'payment_id', 'amount', 'currency'],
} as const;

function reconciliationPayload(payload: RazorpayEvent['payload']) {
  const result: Record<string, {entity: Record<string, string | number | boolean | null>}> = {};
  for (const [kind, fields] of Object.entries(reconciliationFields)) {
    const wrapper = payload[kind];
    if (!isRecord(wrapper) || !isRecord(wrapper.entity)) continue;
    const entity: Record<string, string | number | boolean | null> = {};
    for (const field of fields) {
      const value = wrapper.entity[field];
      if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        entity[field] = value;
      }
    }
    result[kind] = {entity};
  }
  return result;
}

function validEvent(value: unknown): value is RazorpayEvent {
  return isRecord(value)
    && typeof value.event === 'string'
    && value.event.length > 0
    && value.event.length <= 200
    && Number.isSafeInteger(value.created_at)
    && (value.created_at as number) > 0
    && isRecord(value.payload);
}

export async function POST(request: Request) {
  let raw: Buffer;
  try {
    raw = await readBoundedRequestBody(request, WEBHOOK_MAX_BYTES);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof RequestBodyTooLarge
        ? 'Payload too large.'
        : 'Could not read webhook payload.' },
      { status: error instanceof RequestBodyTooLarge ? 413 : 400 },
    );
  }

  // Authenticate the original bytes before decoding or parsing the body.
  const signature = request.headers.get('x-razorpay-signature');
  try {
    if (!signature || !verifyRazorpayWebhook(raw, signature)) {
      return NextResponse.json({ error: 'Invalid signature.' }, { status: 401 });
    }
  } catch {
    return NextResponse.json(
      { error: 'Webhook authentication unavailable.' }, { status: 503 },
    );
  }

  let event: unknown;
  try {
    event = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }
  const eventId = request.headers.get('x-razorpay-event-id')?.trim();
  if (!eventId || eventId.length > 200 || !validEvent(event)) {
    return NextResponse.json({ error: 'Invalid event.' }, { status: 400 });
  }
  if (!serviceAdminConfigured()) {
    return NextResponse.json(
      { error: 'Webhook processing unavailable; retry required.' },
      { status: 503 },
    );
  }
  try {
    const verified = {
      event_id: eventId,
      event_name: event.event,
      event_created_at: event.created_at,
      event_payload: reconciliationPayload(event.payload),
    };
    const result = await reconcileVerifiedBillingWebhook(verified);
    const subscriptionId = verified.event_payload.subscription?.entity.id;
    try {
      if (typeof subscriptionId === 'string') await releaseSupersededSubscriptions(subscriptionId);
    } finally {
      // Cancellations owed in other scopes run after the response and never fail this event.
      scheduleProviderCancelDrain();
    }
    scheduleTransactionalMail();
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: 'Webhook processing failed; retry required.' }, { status: 500 },
    );
  }
}
