/** Automatic retries are reserved for resolved infrastructure upgrades.
 * A failed financial extraction requires an explicit user/support decision;
 * silently replaying it can exhaust all attempts before the user sees why.
 */
export type AutoRecoveryJob = {
  id: string;
  status: string;
  error_code: string | null;
  attempts: number;
};

const AUTO_RECOVERABLE_ERRORS = new Set([
  'platform_schema_recovered',
  'enrichment_upgrade_available',
]);

export function canAutoResumeJob(
  job: AutoRecoveryJob | null | undefined,
  hasPermission: boolean,
): boolean {
  return hasPermission
    && !!job
    && typeof job.id === 'string'
    && job.id.length > 0
    && job.status === 'failed'
    && AUTO_RECOVERABLE_ERRORS.has(job.error_code || '')
    && Number.isInteger(job.attempts)
    && job.attempts >= 0
    && job.attempts < 5;
}

/** Versioned, per-job and per-error; set BEFORE network dispatch. */
export function autoRecoveryStorageKey(
  job: Pick<AutoRecoveryJob, 'id' | 'error_code'>,
): string {
  return `bankverto:processing-auto-resume:v4:${job.id}:${job.error_code || 'none'}`;
}
