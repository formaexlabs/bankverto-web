import 'server-only';
import {randomUUID} from 'node:crypto';
import {createServiceAdmin} from './supabase/service-admin';
import {readStatementPdf} from './processing-source-pdf';
import {createStatementWorkersAi, verifyStatementLedger} from './processing-workers-ai.mjs';

const maxUploadBytes = 25 * 1024 * 1024;
const maxPages = 200;

export type CloudflareDispatchStatus = 'completed' | 'terminal' | 'deferred';

class InputRequired extends Error {
  constructor(readonly code: 'password_required' | 'invalid_password') {super(code);}
}

/** Jobs share the existing identity, retry accounting and fenced worker lease. */
export async function runCloudflarePdfJob(message: {jobId: string; dispatchToken: string}): Promise<CloudflareDispatchStatus> {
  const provider = createStatementWorkersAi();
  const deadline = AbortSignal.timeout(250_000);
  const db = createServiceAdmin(deadline);
  const validation = await db.rpc('validate_processing_dispatch', {p_job_id: message.jobId, p_token: message.dispatchToken});
  if (validation.error) throw new Error('dispatch_authorization_unavailable');
  if (validation.data !== true) return 'terminal';

  const worker = 'cloudflare-vision:' + randomUUID();
  const lease = {p_job_id: message.jobId, p_worker_id: worker};
  const claim = await db.rpc('claim_processing_job', lease);
  if (claim.error) throw new Error('processing_claim_unavailable');
  const job = Array.isArray(claim.data) ? claim.data[0] : claim.data;
  if (!job || !job.id) return 'deferred';
  if (job.status === 'completed') return 'completed';
  if (['failed', 'awaiting_input', 'cancelled'].includes(job.status)) return 'terminal';
  if (job.status !== 'processing' || job.worker_id !== worker) return 'deferred';

  async function update(status: string, stage: string, progress: number, errorCode: string | null, message: string | null) {
    // A provider deadline must leave time to record the reason or stop for manual recovery.
    const finish = createServiceAdmin(AbortSignal.timeout(8000));
    const result = await finish.rpc('update_processing_job', {...lease, p_patch: {
      status, stage, progress, error_code: errorCode, error_message: message,
    }});
    if (result.error) throw new Error('processing_status_unavailable');
    return result.data === true;
  }

  if (job.progress >= 30) {
    if (!await update('failed', 'failed', job.progress, 'processing_failed',
      'Processing stopped after reading started. Start processing to retry manually.')) return 'deferred';
    return 'terminal';
  }

  let paidReadingStarted = false;
  try {
    const lookup = await db.from('documents').select('storage_path,source_sha256,byte_size,mime_type,source_deleted_at')
      .eq('id', job.document_id).eq('workspace_id', job.workspace_id).maybeSingle();
    if (lookup.error) throw new Error('source_lookup_unavailable');
    const source = lookup.data;
    if (!source || source.mime_type !== 'application/pdf' || source.source_deleted_at ||
        !source.storage_path || !source.source_sha256 || !Number.isSafeInteger(source.byte_size) ||
        source.byte_size < 1 || source.byte_size > maxUploadBytes) {
      return await update('failed', 'failed', 5, 'unsupported_document', 'This PDF is unavailable or could not be verified.') ? 'terminal' : 'deferred';
    }

    const downloaded = await db.storage.from('bank-statements').download(source.storage_path);
    if (downloaded.error || !downloaded.data) throw new Error('source_download_unavailable');
    if (downloaded.data.size !== source.byte_size) throw new Error('source_checksum_mismatch');
    const bytes = Buffer.from(await downloaded.data.arrayBuffer());

    let password: string | undefined;
    if (job.input_secret_ciphertext) {
      if (typeof job.input_secret_expires_at !== 'string' || !(Date.parse(job.input_secret_expires_at) > Date.now())) {
        throw new InputRequired('password_required');
      }
      const {readCloudflarePdfPassword} = await import('./processing-cloudflare-password');
      password = readCloudflarePdfPassword(job);
    }
    const reader = readStatementPdf(bytes, {byteSize: source.byte_size, sha256: source.source_sha256}, maxPages, password);
    const pages: Array<{pageNumber: number; rows: Awaited<ReturnType<typeof provider.extractPage>>['rows']}> = [];
    let first: Buffer | undefined, last: Buffer | undefined, pageCount = 0;
    for await (const page of reader) {
      deadline.throwIfAborted();
      if (!paidReadingStarted) {
        if (!await update('processing', 'cloudflare_parsing', 30, null, null)) return 'deferred';
        paidReadingStarted = true;
      }
      const extracted = await provider.extractPage(page.jpeg, deadline);
      pages.push({pageNumber: page.pageNumber, rows: extracted.rows});
      pageCount = page.pageCount;
      first ??= page.jpeg;
      last = page.jpeg;
    }
    if (!first || !last) throw new Error('statement_evidence_mismatch');
    const printed = await provider.readPrintedSummary(first === last ? [first] : [first, last], deadline);
    const ledger = verifyStatementLedger(pages, pageCount, printed);
    const finalized = await db.rpc('finalize_cloudflare_statement', {
      ...lease, p_source_sha256: source.source_sha256, p_page_count: pageCount,
      p_rows: ledger.rows, p_financial: ledger.financial,
    });
    if (finalized.error || finalized.data !== ledger.rows.length) throw new Error('ledger_write_failed');
    return 'completed';
  } catch (failure) {
    const error = failure instanceof Error ? failure : null;
    if (error instanceof InputRequired || error?.name === 'PasswordException' ||
        error?.message === 'processing_password_needs_resubmission') {
      const passwordCode = error instanceof InputRequired ? error.code :
        error && 'code' in error && error.code === 2 ? 'invalid_password' : 'password_required';
      const changed = await update('awaiting_input', 'awaiting_input', 5, passwordCode, 'Enter the correct PDF password to continue.');
      return changed ? 'terminal' : 'deferred';
    }
    if (error?.message === 'source_checksum_mismatch' || error?.message === 'invalid_pdf_source') {
      const changed = await update('failed', 'failed', 5, 'source_checksum_mismatch',
        'The stored source could not be verified. Upload a new copy.');
      return changed ? 'terminal' : 'deferred';
    }
    if (!paidReadingStarted && job.attempts < 5 &&
        ['source_lookup_unavailable', 'source_download_unavailable'].includes(error?.message ?? '')) {
      await update('queued', 'retrying', 5, 'processing_retry', 'The source is temporarily unavailable. Processing will retry.');
      return 'deferred';
    }

    const evidenceFailed = error?.message === 'statement_evidence_mismatch';
    const changed = await update('failed', evidenceFailed ? 'review_required' : 'failed', paidReadingStarted ? 30 : 5,
      evidenceFailed ? 'local_financial_review_required' : 'processing_failed',
      evidenceFailed ? 'The extracted ledger could not be reconciled against the printed statement totals.' :
        'Processing stopped. Start processing to retry manually.');
    return changed ? 'terminal' : 'deferred';
  }
}
