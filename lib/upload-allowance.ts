export const MAX_UPLOAD_BATCH_FILES = 30;
export const MAX_UPLOAD_FILE_BYTES = 25 * 1024 * 1024;

export type UploadAllowance = {
  workspaceId: string;
  planName: string;
  planCode: string;
  uploadLimit: number | null;
  uploadsUsed: number;
  uploadsRemaining: number | null;
  pageLimit?: number | null;
  pagesUsed?: number;
  pagesRemaining?: number | null;
  paygBalance?: number;
  /** Server-resolved ca_bulk_upload entitlement. Absent or false means one statement at a time on CA plans. */
  bulkUpload?: boolean;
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
  const result: UploadAllowance = {
    workspaceId: v.workspaceId,
    planName: v.planName,
    planCode: v.planCode,
    uploadLimit: v.uploadLimit as number | null,
    uploadsUsed: v.uploadsUsed as number,
    uploadsRemaining: v.uploadsRemaining as number | null,
  };
  if ('pageLimit' in v && (v.pageLimit === null || count(v.pageLimit))) result.pageLimit = v.pageLimit as number | null;
  if ('pagesUsed' in v && count(v.pagesUsed)) result.pagesUsed = v.pagesUsed as number;
  if ('pagesRemaining' in v && (v.pagesRemaining === null || count(v.pagesRemaining))) result.pagesRemaining = v.pagesRemaining as number | null;
  if ('paygBalance' in v && count(v.paygBalance)) result.paygBalance = v.paygBalance as number;
  if (v.bulkUpload === true) result.bulkUpload = true;
  return result;
}

/** CA workspaces upload one statement at a time unless the server granted the ca_bulk_upload entitlement. */
export function isSingleFilePlan(allowance: Pick<UploadAllowance, 'planCode' | 'bulkUpload'>): boolean {
  return allowance.planCode.startsWith('ca_') && allowance.bulkUpload !== true;
}

export function uploadAllowanceLabel(allowance: UploadAllowance): string {
  const pageSuffix = typeof allowance.pagesRemaining === 'number'
    ? ` · ${allowance.pagesRemaining} page${allowance.pagesRemaining === 1 ? '' : 's'} left`
    : '';
  if (isSingleFilePlan(allowance)) {
    if (allowance.uploadsRemaining === null) {
      return `${allowance.planName} · 1 statement at a time (bulk upload needs a plan that includes it) · 25 MB per file${pageSuffix}`;
    }
    const left = allowance.uploadsRemaining;
    return `${allowance.planName} · ${left} upload${left === 1 ? '' : 's'} remaining this month · 1 statement at a time · 25 MB per file${pageSuffix}`;
  }
  if (allowance.uploadsRemaining === null) return `${allowance.planName} · Up to ${MAX_UPLOAD_BATCH_FILES} files per batch · 25 MB per file${pageSuffix}`;
  const left = allowance.uploadsRemaining;
  return `${allowance.planName} · ${left} upload${left === 1 ? '' : 's'} remaining this month · 25 MB per file${pageSuffix}`;
}

export function newUploadBatchLimit(allowance: UploadAllowance): number {
  const maxFiles = isSingleFilePlan(allowance) ? 1 : MAX_UPLOAD_BATCH_FILES;
  return Math.min(maxFiles, allowance.uploadsRemaining ?? maxFiles);
}
