import { serviceBridgeConfiguration } from './billing-readiness.ts';

/** Check statement dispatch configuration without transmitting customer data. */
export async function processingReadiness(mimeType?: string) {
  if (process.env.BANKVERTO_CLOUDFLARE_PDF_PROCESSING === 'true' &&
      (mimeType === undefined || ['application/pdf','image/png','image/jpeg'].includes(mimeType))) {
    try {
      const {createStatementWorkersAi} = await import('./processing-workers-ai.mjs');
      createStatementWorkersAi();
      if (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() &&
          /^[0-9a-f]{64}$/i.test(process.env.BANKVERTO_PROCESSING_INPUT_KEY?.trim() ?? '')) {
        return {ready:true,reason:null,statementInterpretationVersion:0,sourceConfirmationVersion:0};
      }
    } catch {
      // A missing account must not route a visual input to another provider.
    }
    return {ready:false,reason:'processing_setup_pending'};
  }
  const bridge = serviceBridgeConfiguration();
  if (!bridge?.headers['Modal-Key']) return { ready: false, reason: 'processing_setup_pending' };
  try {
    const response = await fetch(bridge.base + '/v1/internal/processing-readiness', {
      headers: bridge.headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    const result = response.ok ? await response.json() : null;
    if (result?.processor === 'modal' && result.version === 1) {
      return { ready: true, reason: null, statementInterpretationVersion: 0, sourceConfirmationVersion: 0 };
    }
  } catch {
    // Return a stable status without including provider or request details.
  }
  return { ready: false, reason: 'processing_unavailable' };
}
