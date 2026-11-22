import 'server-only';
import { after } from 'next/server';
import { SeverityNumber } from '@opentelemetry/api-logs';
import { loggerProvider } from '@/instrumentation';

type LogAttributes = Record<string, string | boolean>;

export function emitPostHogLog(
  body: string,
  severityNumber: SeverityNumber,
  attributes: LogAttributes,
) {
  try {
    const provider = loggerProvider;
    provider?.getLogger('bankverto-posthog').emit({
      body,
      severityNumber,
      attributes,
    });
    if (provider) after(() => provider.forceFlush().catch(() => {}));
  } catch {
    // Logging must never interrupt statement processing.
  }
}
