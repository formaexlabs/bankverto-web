// An upload is identified by (workspace_id, upload_request_id, source_hash). The document ID is derived
// from that triple, so a retried preparation, a lost response or a second tab converges on ONE document,
// ONE quota reservation and ONE upload session instead of creating another.
const NAMESPACE = 'bankverto-upload-v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HASH = /^[a-f0-9]{64}$/;

export function validUploadRequestId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export function validSourceHash(value: unknown): value is string {
  return typeof value === 'string' && HASH.test(value);
}

export async function deriveUploadDocumentId(workspaceId: string, uploadRequestId: string, sourceHash: string): Promise<string> {
  if (!UUID.test(workspaceId) || !validUploadRequestId(uploadRequestId) || !validSourceHash(sourceHash)) {
    throw new Error('invalid_upload_identity');
  }
  const input = new TextEncoder().encode([NAMESPACE, workspaceId.toLowerCase(), uploadRequestId.toLowerCase(), sourceHash].join('|'));
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', input)).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5 layout
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Where a prepared upload stands, as far as the server's own records show. */
export type UploadPreparationState =
  | 'not_found'
  | 'preparation_pending'
  | 'transfer_in_progress'
  | 'finalization_pending'
  | 'dispatched';

export function classifyUploadState(
  document: {status?: string | null} | null | undefined,
  job: {status?: string | null; stage?: string | null; attempts?: number | null; started_at?: string | null} | null | undefined,
): UploadPreparationState {
  // Nothing committed yet: the preparation transaction has not finished (or never started).
  if (!document) return 'preparation_pending';
  // The record exists but the file is not in storage yet.
  if (!job || job.stage === 'awaiting_upload' || document.status === 'awaiting_upload') return 'transfer_in_progress';
  // The file is stored; the job has not been handed to the queue yet.
  if (job.status === 'queued' && !job.started_at && !(job.attempts && job.attempts > 0) &&
      !['dispatched', 'continuing', 'retrying'].includes(job.stage ?? '')) return 'finalization_pending';
  return 'dispatched';
}
