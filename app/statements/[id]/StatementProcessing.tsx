'use client';
import {extractionErrorHint} from '@/lib/processing-errors';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import PartialDateCompletion from '../../components/PartialDateCompletion';
import FormatSupportUpload from '../../components/FormatSupportUpload';
import ProcessingStatus from '../../components/ProcessingStatus';
import { isRecoverableAIProviderError,sourceNeedsReplacement as needsReplacementSource } from '@/lib/processing-errors';
import {
  autoRecoveryStorageKey,
  canAutoResumeJob,
} from '@/lib/statement-auto-recovery';
import { startVisiblePolling } from '@/lib/visible-polling';

type Job = {
  enrichment_completed_rows?: number;
  enrichment_total_rows?: number;
  id: string;
  status: string;
  stage: string | null;
  progress: number | null;
  attempts: number;
  continuations: number;
  started_at: string | null;
  updated_at: string | null;
  error_code: string | null;
  error_message: string | null;
};

type Props = {
  job: Job | null;
  documentStatus: string;
  documentId?: string;
  canProcess: boolean;
  resumeUploadHref?: string;
  uploadHref: string;
  supportHref?: string;
};

const EXTRACTION_FAILURES = new Set([
  'empty_transaction_table',
  'no_transactions_detected',
  'incomplete_table_row',
  'incomplete_structured_extraction',
  'incomplete_statement_pages',
  'conflicting_source_balances',
  'ambiguous_ocr_table',
  'incomplete_ocr_table',
  'incomplete_extraction',
  'ocr_balance_mismatch',
  'ocr_financial_consensus_failed',
]);

export default function StatementProcessing({
  job, documentStatus, documentId, canProcess, resumeUploadHref, uploadHref,
  supportHref = '/support',
}: Props) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestInFlight = useRef(false);
  const recoveryStarted = useRef(false);

  const partial = documentStatus === 'partial'&&!['queued','processing','completed'].includes(job?.status||'');
  const status = partial ? 'partial' : job?.status || documentStatus;
  const active = status === 'queued' || status === 'processing';
  const needsPassword = status === 'awaiting_input';
  const waitingForUpload = job?.stage === 'awaiting_upload';
  const errorCode = job?.error_code;
  const recoveryExpired = errorCode === 'recovery_window_expired';
  const recoverableAI = isRecoverableAIProviderError(errorCode);
  const extractionBlocked = EXTRACTION_FAILURES.has(errorCode || '');
  const sourceNeedsReplacement = needsReplacementSource(errorCode);
  const exhausted = (job?.attempts || 0) >= 5 && !recoverableAI && !needsPassword;

  // Failed jobs must NOT poll forever or burn the user's API quota.
  // Explicitly resumed jobs will enter queued/processing and start polling.
  useEffect(() => {
    if (!active) return;
    return startVisiblePolling(() => router.refresh(), 5000);
  }, [active, router]);

  const jobId = job?.id;
  const startProcessing = useCallback(() => {
    if (!jobId || requestInFlight.current) return;
    requestInFlight.current = true;
    return fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          jobId,
          ...(needsPassword ? { password } : {}),
        }),
      }).then(async response=>{
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof payload?.error === 'string'
          ? payload.error : 'Processing could not start. Please try again.';
        throw new Error(message);
      }
      setPassword('');
      router.refresh();
    }).catch(cause=>{
      setError(cause instanceof Error
        ? cause.message : 'Could not connect. Try again.');
    }).finally(()=>{
      requestInFlight.current = false;
      setBusy(false);
    });
  }, [jobId, needsPassword, password, router]);

  useEffect(() => {
    if (!canAutoResumeJob(job, canProcess) || recoveryStarted.current) return;
    const key = autoRecoveryStorageKey(job!);
    try {
      if (localStorage.getItem(key) === 'started') return;
      // Persist the marker before dispatch; refreshes and offline errors
      // cannot trigger another automatic attempt.
      localStorage.setItem(key, 'started');
    } catch {
      return; // Explicit manual retry remains available.
    }
    recoveryStarted.current = true;
    void startProcessing();
  }, [job, canProcess, startProcessing]);

  function resume(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);setError('');
    void startProcessing();
  }

  const title = recoveryExpired ? 'Recovery window expired' : needsPassword
    ? 'This PDF needs its password'
    : status === 'failed'
      ? extractionBlocked ? 'Statement extraction could not finish'
        : 'Resume statement processing'
      : 'Ready for processing';

  const explanation = recoveryExpired
    ? 'The recovery window has ended. Upload a new copy of the original statement to process it.'
    : sourceNeedsReplacement
    ? 'No incomplete transactions were saved. This source needs a complete, internally consistent replacement from the bank. Retrying the same file cannot recover missing or conflicting financial evidence.'
    : exhausted
    ? 'The retry limit has been reached. Your original file and saved progress remain available. Contact support to investigate without uploading again.'
    : needsPassword
      ? errorCode === 'invalid_password'
        ? 'That password did not unlock the PDF. Check it and try again.'
        : 'Enter the password provided by your bank to read this PDF.'
      : recoverableAI
        ? 'Extraction progress is saved, but names and categories could not be completed. Resume without uploading the statement again.'
        : extractionBlocked
          ? 'The financial rows could not be verified safely. No incomplete transactions were saved. Your source file remains available; retrying does not use additional page allowance.'
          : 'Your statement is saved. Retry processing without uploading it again or using more of your page allowance.';

  return (
    <section className="statement-progress">
      {partial&&canProcess&&documentId&&job&&<PartialDateCompletion key={documentId} documentId={documentId} jobId={job.id}/>}
      {partial&&!canProcess&&<p className="status warn">This statement is partial. Ask the uploader or a practice administrator to complete missing dates.</p>}
      <ProcessingStatus
        stage={job?.stage || status}
        status={status}
        progress={job?.progress ?? 0}
        attempts={job?.attempts ?? 1}
        continuations={job?.continuations ?? 0}
        startedAt={job?.started_at}
        updatedAt={job?.updated_at}
        errorCode={errorCode}
        completedRows={job?.enrichment_completed_rows}
        totalRows={job?.enrichment_total_rows}
      />
      {status==='failed'&&canProcess&&documentId&&<FormatSupportUpload documentId={documentId}/>}
      {waitingForUpload && (
        <div className="card">
          <h2>Finish the file transfer</h2>
          <p className="muted">
            Processing will start after the source file finishes uploading.
            To resume an interrupted transfer, choose the same original file.
          </p>
          {resumeUploadHref
            ? <Link className="btn" href={resumeUploadHref}>Resume upload</Link>
            : <p className="muted">Ask the uploader to finish the file transfer.</p>}
        </div>
      )}
      {job && !waitingForUpload && ['failed', 'awaiting_input', 'queued'].includes(status) && (
        <div className="card">
          <h2>{title}</h2>
          <p className="muted">{explanation}</p>
          {extractionErrorHint(errorCode)&&<p className="status warn" role="note"><code>{errorCode}</code>: {extractionErrorHint(errorCode)}</p>}
          {errorCode === 'upload_incomplete' || (recoveryExpired && canProcess)
            ? <Link className="btn" href={uploadHref}>Start a new upload</Link>
            : !canProcess
              ? <p className="muted">
                  Ask the uploader or a practice administrator to resume this statement.
                </p>
              : exhausted
                ? <Link className="btn" href={supportHref}>Contact support</Link>
                : sourceNeedsReplacement
                  ? <Link className="btn" href={uploadHref}>Upload a complete, consistent statement</Link>
                : (
                  <form onSubmit={resume} className="statement-resume">
                    {needsPassword && (
                      <label>
                        PDF password
                        <input
                          type="password"
                          autoComplete="off"
                          autoFocus
                          required
                          maxLength={512}
                          value={password}
                          onChange={event => setPassword(event.target.value)}
                        />
                      </label>
                    )}
                    <button className="btn" disabled={busy}>
                      {busy ? 'Starting…' : needsPassword ? 'Unlock and resume'
                        : recoverableAI ? 'Resume processing'
                          : extractionBlocked ? 'Retry extraction' : 'Start processing'}
                    </button>
                  </form>
                )}
          {errorCode && <p className="field-hint">Support code: {errorCode}</p>}
          {error && <p role="alert" className="status warn">{error}</p>}
        </div>
      )}
    </section>
  );
}
