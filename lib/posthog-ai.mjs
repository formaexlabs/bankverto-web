import {randomUUID} from 'node:crypto';
import {PostHog} from 'posthog-node';

let client;
let checkedConfiguration = false;

function getClient() {
  if (checkedConfiguration) return client;
  checkedConfiguration = true;
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  if (!token || !host) {
    if (process.env.NODE_ENV !== 'production') {
      for (const variable of [!token && 'NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN', !host && 'NEXT_PUBLIC_POSTHOG_HOST'].filter(Boolean)) {
        console.warn(`${variable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variable} is configured`);
      }
    }
    return null;
  }
  client = new PostHog(token, {
    host,
    privacyMode: true,
    flushAt: 1,
    flushInterval: 0,
    requestTimeout: 2000,
    fetchRetryCount: 0,
  });
  return client;
}

export function createAiObservability(distinctId) {
  const posthog = getClient();
  const sessionId = randomUUID();
  const traceId = randomUUID();

  return {
    captureGeneration({spanName, model, maxTokens, startedAt, status, isError = false, stopReason}) {
      if (!posthog || !distinctId) return;
      try {
        posthog.capture({
          distinctId,
          event: '$ai_generation',
          properties: {
            $ai_trace_id: traceId,
            $ai_session_id: sessionId,
            $ai_span_id: randomUUID(),
            $ai_span_name: spanName,
            $ai_model: model,
            $ai_provider: 'cloudflare_workers_ai',
            $ai_max_tokens: maxTokens,
            $ai_temperature: 0,
            $ai_latency: (Date.now() - startedAt) / 1000,
            ...(typeof status === 'number' ? {$ai_http_status: status} : {}),
            ...(isError ? {$ai_is_error: true} : {}),
            ...(stopReason ? {$ai_stop_reason: stopReason} : {}),
          },
        });
      } catch {
        // Observability must not affect statement processing.
      }
    },
    async flush() {
      if (posthog) await posthog.flush().catch(() => {});
    },
  };
}
