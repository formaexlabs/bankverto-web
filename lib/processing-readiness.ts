import { serviceBridgeConfiguration } from '@/lib/billing-readiness';

/** Probe the authenticated Modal endpoint without transmitting customer data. */
export async function processingReadiness() {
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
