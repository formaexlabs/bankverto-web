/** Exact-body webhook reader: bound bytes before decoding or verifying signatures. */
export class WebhookBodyTooLarge extends Error {
  constructor() { super('webhook_body_too_large'); }
}

export const WEBHOOK_MAX_BYTES = 1_000_000;

/**
 * Content-Length is only an early rejection hint. A missing, false or
 * inaccurate length can never bypass the streaming byte budget.
 */
export async function readBoundedWebhookBody(
  request: Request,
  limit = WEBHOOK_MAX_BYTES,
): Promise<string> {
  const declared = request.headers.get('content-length');
  if (declared && /^\\d+$/.test(declared) && Number(declared) > limit) {
    throw new WebhookBodyTooLarge();
  }
  if (!request.body) return '';

  const reader = request.body.getReader();
  let total = 0;
  const pieces: Buffer[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        // Stop pulling; do not allocate the remaining body in memory.
        void reader.cancel().catch(() => {});
        throw new WebhookBodyTooLarge();
      }
      pieces.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(pieces, total).toString('utf8');
}
