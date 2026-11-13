export class RequestBodyTooLarge extends Error {
  constructor() { super('request_body_too_large'); }
}

const AUTH_REQUEST_MAX_BYTES = 4096;

export async function readAuthRequestBody(request: Request): Promise<unknown> {
  try {
    const body = await readBoundedRequestBody(request, AUTH_REQUEST_MAX_BYTES);
    return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(body));
  } catch (error) {
    if (error instanceof RequestBodyTooLarge) throw error;
    return null;
  }
}

/**
 * Content-Length is only an early rejection hint. A missing, false or
 * inaccurate length can never bypass the streaming byte budget.
 */
export async function readBoundedRequestBody(
  request: Request,
  limit: number,
): Promise<Buffer> {
  const declared = request.headers.get('content-length');
  if (declared && /^\d+$/.test(declared) && Number(declared) > limit) {
    throw new RequestBodyTooLarge();
  }
  if (!request.body) return Buffer.alloc(0);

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
        throw new RequestBodyTooLarge();
      }
      pieces.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(pieces, total);
}
