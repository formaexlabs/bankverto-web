export const MAX_UPLOAD_BATCH_FILES = 30;
export const MAX_UPLOAD_FILE_BYTES = 25 * 1024 * 1024;

export type UploadAllowance = {
  workspaceId: string;
  planName: string;
  planCode: string;
  uploadLimit: number | null;
  uploadsUsed: number;
  uploadsRemaining: number | null;
};

/** Missing or malformed entitlement data must never become an unlimited allowance. */
export function parseUploadAllowance(value: unknown): UploadAllowance | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
  if (typeof v.workspaceId !== 'string' || !v.workspaceId || typeof v.planName !== 'string' || !v.planName ||
      typeof v.planCode !== 'string' || !v.planCode || !count(v.uploadsUsed) ||
      !(v.uploadLimit === null || count(v.uploadLimit)) ||
      !(v.uploadsRemaining === null || count(v.uploadsRemaining))) return null;
  if (v.uploadLimit === null ? v.uploadsRemaining !== null : v.uploadsRemaining !== Math.max(0, v.uploadLimit - v.uploadsUsed)) return null;
  return v as UploadAllowance;
}

export function isSingleFilePlan(allowance: Pick<UploadAllowance, 'planCode'>): boolean {
  return allowance.planCode === 'ca_free';
}

export function uploadAllowanceLabel(allowance: UploadAllowance): string {
  if (isSingleFilePlan(allowance)) {
    if (allowance.uploadsRemaining === null) {
      return `${allowance.planName} · 1 statement at a time (Bulk Upload on paid plans) · 25 MB per file`;
    }
    const left = allowance.uploadsRemaining;
    return `${allowance.planName} · ${left} upload${left === 1 ? '' : 's'} remaining this month · 1 statement at a time · 25 MB per file`;
  }
  if (allowance.uploadsRemaining === null) return `${allowance.planName} · Up to ${MAX_UPLOAD_BATCH_FILES} files per batch · 25 MB per file`;
  const left = allowance.uploadsRemaining;
  return `${allowance.planName} · ${left} upload${left === 1 ? '' : 's'} remaining this month · 25 MB per file`;
}

export function newUploadBatchLimit(allowance: UploadAllowance): number {
  const maxFiles = isSingleFilePlan(allowance) ? 1 : MAX_UPLOAD_BATCH_FILES;
  return Math.min(maxFiles, allowance.uploadsRemaining ?? maxFiles);
}
