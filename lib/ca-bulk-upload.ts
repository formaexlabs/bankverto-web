import type {SupabaseClient} from '@supabase/supabase-js';
import {hasCABulkUpload, isCAPlanCode} from '@/lib/ca-plan-catalog';

export const IN_FLIGHT_WINDOW_MS = 20 * 60_000;
export type BulkIntakeDenial = {status: number; body: {error: string; code: string}};

/**
 * Server-side CA bulk intake gate (fail-closed). A CA workspace without the ca_bulk_upload
 * entitlement may only run one statement at a time: a declared batch larger than one is refused,
 * and so is a new upload while another statement in the workspace is still being uploaded or processed.
 * Returns null when the upload may proceed.
 */
export async function checkCABulkIntake(
  supabase: SupabaseClient,
  input: {userId: string; workspaceId: string; planCode: string | undefined; batchSize: number; documentId: string; resuming: boolean},
): Promise<BulkIntakeDenial | null> {
  if (!isCAPlanCode(input.planCode)) return null;
  if (await hasCABulkUpload(supabase, input.userId, input.workspaceId)) return null;
  if (input.batchSize > 1) {
    return {status: 403, body: {error: 'Bulk upload is not included in your CA plan. Upload one statement at a time or upgrade.', code: 'bulk_upload_not_included'}};
  }
  if (input.resuming) return null;
  const since = new Date(Date.now() - IN_FLIGHT_WINDOW_MS).toISOString();
  const {data, error} = await supabase.from('documents').select('id')
    .eq('workspace_id', input.workspaceId).in('status', ['uploaded', 'queued', 'processing'])
    .gte('created_at', since).neq('id', input.documentId).limit(1);
  if (error) return {status: 503, body: {error: 'Could not verify your upload plan. Retry shortly.', code: 'bulk_upload_check_unavailable'}};
  if (data && data.length > 0) {
    return {status: 409, body: {error: 'Wait for your current statement to finish, or upgrade to upload several at once.', code: 'single_upload_in_progress'}};
  }
  return null;
}

/** Declared batch size from a request body; anything invalid counts as a single file. */
export function declaredBatchSize(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 30 ? value : 1;
}
