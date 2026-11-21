import { handleCallback } from '@vercel/queue';

class ProcessingDeferred extends Error {
  constructor(readonly seconds: number) {
    super('processing_deferred');
  }
}

export const POST: (request: Request) => Promise<Response> = handleCallback(
  async (message: { jobId?: string; dispatchToken?: string; processor?: string }) => {
    if (typeof message?.jobId !== 'string' || !message.jobId ||
        typeof message.dispatchToken !== 'string' || !message.dispatchToken) {
      throw new Error('invalid_queue_message');
    }
    if (message.processor === 'cloudflare-pdf') {
      if (process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING !== 'true') throw new Error('cloudflare_worker_not_enabled');
      const {runCloudflarePdfJob} = await import('@/lib/processing-cloudflare-job');
      const result = await runCloudflarePdfJob({jobId: message.jobId, dispatchToken: message.dispatchToken});
      if (result === 'deferred') throw new ProcessingDeferred(30);
      return;
    }
    const { serviceBridgeConfiguration } = await import('@/lib/billing-readiness');
    const bridge = serviceBridgeConfiguration();
    if (!bridge?.headers['Modal-Key']) throw new Error('modal_worker_not_configured');
    const response = await fetch(bridge.base + '/v1/internal/dispatch', {
      method: 'POST',
      headers: { ...bridge.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ job_id: message.jobId, dispatch_token: message.dispatchToken }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error('modal_dispatch_failed');
    const result = await response.json();
    if (result?.status === 'completed' || result?.status === 'terminal') return;
    if (result?.status === 'deferred') {
      const delay = Number(result.retry_after_seconds);
      throw new ProcessingDeferred(Number.isFinite(delay) ? Math.max(1, Math.min(900, Math.ceil(delay))) : 30);
    }
    throw new Error('invalid_worker_response');
  }, {
    visibilityTimeoutSeconds: process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING === 'true' ? 300 : 60,
    retry: error => ({ afterSeconds: error instanceof ProcessingDeferred ? error.seconds : 30 }),
  },
);

export const dynamic = 'force-dynamic';
