import {scheduleTransactionalMail} from '@/lib/transactional-mail';
import { NextResponse } from 'next/server';
import { billingBridge, billingBridgeConfigured } from '@/lib/billing-bridge';
import { verifyRazorpayWebhook } from '@/lib/razorpay';
import { isRecord } from '@/lib/request-validation';
import {
  readBoundedWebhookBody,
  WebhookBodyTooLarge,
} from '@/lib/webhook-body';

type RazorpayEvent = {
  event: string;
  created_at: number;
  payload: Record<string, unknown>;
};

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
  let raw: string;
  try {
    raw = await readBoundedWebhookBody(request);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof WebhookBodyTooLarge
        ? 'Payload too large.'
        : 'Could not read webhook payload.' },
      { status: error instanceof WebhookBodyTooLarge ? 413 : 400 },
    );
  }

  // Signature verification must use the exact original bytes decoded as UTF-8.
  // Do not parse or trust event fields before authentication.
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
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }
  const eventId = request.headers.get('x-razorpay-event-id')?.trim();
  if (!eventId || eventId.length > 200 || !validEvent(event)) {
    return NextResponse.json({ error: 'Invalid event.' }, { status: 400 });
  }
  if (!billingBridgeConfigured()) {
    return NextResponse.json(
      { error: 'Webhook processing unavailable; retry required.' },
      { status: 503 },
    );
  }
  try {
    const result = await billingBridge({
      action:'apply_webhook',
      event_id: eventId,
      event_name: event.event,
      event_created_at: event.created_at,
      event_payload: event.payload,
    });
    scheduleTransactionalMail();
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: 'Webhook processing failed; retry required.' }, { status: 500 },
    );
  }
}
