// Real job telemetry written by the queue worker (processing_jobs columns). The browser never
// estimates pages from the coarse progress percentage, and never decides recovery from a guess.
export type JobTelemetry = {
  status?: string | null;
  completedPages?: number | null;
  totalPages?: number | null;
  currentPage?: number | null;
  lastCheckpointAt?: string | null;
  lastWorkerHeartbeat?: string | null;
  leaseUntil?: string | null;
  nextAttemptAt?: string | null;
  updatedAt?: string | null;
  blockedReason?: string | null;
};

const finiteNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

function time(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** The server-side lease deadline has passed. A missing lease is not an expired lease. */
export function isLeaseExpired(leaseUntil: string | null | undefined, now: number): boolean {
  const deadline = time(leaseUntil);
  return deadline !== null && deadline <= now;
}

/** A queued job is given this long, after its server-side enqueue or retry time, to be claimed. */
export const QUEUE_PICKUP_GRACE_MS = 3 * 60_000;

/**
 * Manual recovery comes from server timestamps only, never from how long the browser has waited:
 *  - processing: only after the worker's lease_until has actually expired;
 *  - queued: no worker ever held a lease, so the queue delivery itself was lost. Offered once the
 *    server-recorded retry slot (next_attempt_at, else the enqueue write updated_at) is more than
 *    QUEUE_PICKUP_GRACE_MS in the past. Re-dispatch is idempotent, so no live work can be duplicated.
 */
export function manualRecoveryAvailable(t: Pick<JobTelemetry, 'status' | 'leaseUntil' | 'nextAttemptAt' | 'updatedAt'>, now: number | null): boolean {
  if (now === null) return false;
  if (t.status === 'processing') return isLeaseExpired(t.leaseUntil, now);
  if (t.status === 'queued') {
    const reference = time(t.nextAttemptAt) ?? time(t.updatedAt);
    return reference !== null && reference + QUEUE_PICKUP_GRACE_MS <= now;
  }
  return false;
}

export function pageCounts(t: JobTelemetry): {completed: number; total: number} | null {
  const total = finiteNumber(t.totalPages);
  if (total === null || total < 1) return null;
  const completed = Math.max(0, Math.min(total, finiteNumber(t.completedPages) ?? 0));
  return {completed, total};
}

export function savedPagesLabel(t: JobTelemetry): string | null {
  const counts = pageCounts(t);
  if (!counts) return null;
  return `Saved ${counts.completed} of ${counts.total} page${counts.total === 1 ? '' : 's'}`;
}

export function ageLabel(timestamp: string | null | undefined, now: number | null, prefix: string): string | null {
  const at = time(timestamp);
  if (at === null || now === null) return null;
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 5) return `${prefix} just now`;
  if (seconds < 60) return `${prefix} ${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${prefix} ${minutes}m ago`;
  return `${prefix} ${Math.floor(minutes / 60)}h ago`;
}

const BLOCKED_COPY: Record<string, string> = {
  provider_rate_limited: 'Waiting for AI capacity (rate limited)',
  provider_unavailable: 'AI service temporarily unavailable; retrying',
  provider_timeout: 'AI service is slow; retrying this page',
  provider_unreachable: 'AI service unreachable; retrying',
  provider_failed: 'AI service returned an error; retrying',
  invalid_output: 'Re-reading a page the AI could not parse',
  output_truncated: 'Re-reading a long page in detail',
};

/** One line saying what the worker is doing right now, from the server's own fields. */
export function workerStateLabel(t: JobTelemetry, now: number | null): string | null {
  const status = t.status ?? null;
  if (t.blockedReason && (status === 'queued' || status === 'processing')) {
    return BLOCKED_COPY[t.blockedReason] ?? 'Waiting to retry a page';
  }
  if (status === 'queued') return 'Waiting for worker lease';
  if (status === 'processing') {
    if (t.leaseUntil && now !== null && isLeaseExpired(t.leaseUntil, now)) return 'Worker lease expired; recovery is available';
    const page = finiteNumber(t.currentPage);
    return page && page > 0 ? `Reading page ${page}` : 'Worker active';
  }
  return null;
}
