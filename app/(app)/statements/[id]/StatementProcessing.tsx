'use client';
import {extractionErrorHint,isExtractionFailure,isLegacyLayoutProviderError,needsSourceConfirmation,needsPrivateSourceReview} from '@/lib/processing-errors';
import {STATEMENT_CURRENCIES} from '@/lib/statement-currencies';
import {STATEMENT_LANGUAGES} from '@/lib/statement-languages';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import PartialDateCompletion from '../../../components/PartialDateCompletion';
import FormatSupportUpload from '../../../components/FormatSupportUpload';
import ProcessingStatus from '../../../components/ProcessingStatus';
import SemanticEnrichmentStatus,{type SemanticStatus} from './SemanticEnrichmentStatus';
import { isRecoverableAIProviderError,sourceNeedsReplacement as needsReplacementSource } from '@/lib/processing-errors';
import { startVisiblePolling } from '@/lib/visible-polling';
import { createTimeoutSignal } from '@/lib/abort-signal';
import { manualRecoveryAvailable } from '@/lib/processing-telemetry';
import { useBrowserClock } from '@/lib/browser-clock';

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
  // Real worker telemetry (processing_jobs). Absent on rows read before the Phase 2 migration.
  completed_pages?: number | null;
  total_pages?: number | null;
  current_page?: number | null;
  last_checkpoint_at?: string | null;
  last_worker_heartbeat?: string | null;
  lease_until?: string | null;
  next_attempt_at?: string | null;
  blocked_reason?: string | null;
};

type Props = {
  job: Job | null;
  documentStatus: string;
  documentId?: string;
  canProcess: boolean;
  resumeUploadHref?: string;
  uploadHref: string;
  upgradeHref?: string;
  pageCount?: number | null;
  quotaAvailableNow?: boolean;
  supportHref?: string;
  expiredFromErrorCode?: string | null;
  semanticStatus?: SemanticStatus | null;
  semanticLocked?: boolean;
  semanticExpected?: boolean;
};

const languageNames=new Intl.DisplayNames(['en'],{type:'language'});
const currencyNames=new Intl.DisplayNames(['en'],{type:'currency'});

export default function StatementProcessing({
  job: propJob, documentStatus: propDocumentStatus, documentId, canProcess, resumeUploadHref, uploadHref,
  upgradeHref = '/upgrade', pageCount = null, quotaAvailableNow = false,
  supportHref = '/support', expiredFromErrorCode = null,
  semanticStatus = null, semanticLocked = false, semanticExpected = false,
}: Props) {
  const router = useRouter();
  const [isRefreshing, startRefreshTransition] = useTransition();
  const [polledState, setPolledState] = useState<{
    sourceKey: string;
    job: Job | null;
    documentStatus: string;
  } | null>(null);
  const propKey = `${documentId ?? ''}:${propDocumentStatus}:${propJob?.id ?? ''}:${propJob?.status ?? ''}:${propJob?.stage ?? ''}:${propJob?.updated_at ?? ''}`;
  const activePoll = polledState && polledState.sourceKey === propKey ? polledState : null;
  const job = activePoll ? activePoll.job : propJob;
  const documentStatus = activePoll ? activePoll.documentStatus : propDocumentStatus;
  const [password, setPassword] = useState('');
  const [decimalSeparator,setDecimalSeparator]=useState('');
  const [statementLocale,setStatementLocale]=useState('');
  const [amountConvention,setAmountConvention]=useState('');
  const [statementDateOrder,setStatementDateOrder]=useState('');
  const [statementCurrency,setStatementCurrency]=useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryable, setRetryable] = useState(true);
  const requestInFlight = useRef(false);
  const refreshedTransitionRef = useRef<string | null>(null);

  const partial = documentStatus === 'partial'&&!['queued','processing','retrying','completed'].includes(job?.status||'');
  const status = partial ? 'partial' : job?.status || documentStatus;
  const active = status === 'queued' || status === 'processing' || status === 'retrying';
  const errorCode = job?.error_code;
  const needsPassword = status === 'awaiting_input' || errorCode === 'password_required' || errorCode === 'invalid_password';
  const waitingForUpload = job?.stage === 'awaiting_upload';
  const monthlyLimitHit = errorCode === 'monthly_page_limit_reached' || errorCode === 'ca_page_quota_reached';
  const ledgerWriteFailed = errorCode === 'ledger_write_failed';
  const needsInterpretation=['ambiguous_amount_format','ambiguous_date_locale','amount_direction_requires_review'].includes(errorCode||'')||needsSourceConfirmation(errorCode);
  const emptyExtraction = status === 'failed' && errorCode === 'no_transactions_detected';
  const sourceReview=status==='failed'&&(needsPrivateSourceReview(errorCode) || emptyExtraction);
  const canRetryVision = sourceReview && (errorCode === 'local_financial_review_required' || emptyExtraction) && canProcess && (job?.attempts || 0) < 5;
  const recoveryExpired = errorCode === 'recovery_window_expired';
  const recoverableAI = isRecoverableAIProviderError(errorCode);
  const extractionBlocked = isExtractionFailure(errorCode) || isLegacyLayoutProviderError(errorCode);
  const sourceNeedsReplacement = needsReplacementSource(errorCode);
  const contactSupport = errorCode === 'checkpoint_integrity_failed' || errorCode === 'checkpoint_schema_or_data_error';
  const exhausted = (job?.attempts || 0) >= 5 && !recoverableAI && !needsPassword && !needsInterpretation && !isLegacyLayoutProviderError(errorCode) && !monthlyLimitHit && !ledgerWriteFailed;
  const pending = busy || isRefreshing;

  // Poll the lightweight JSON status endpoint with progressive backoff (2s -> 5s -> 10s),
  // calling router.refresh() only once when the job leaves an active state.
  // Failed jobs must NOT poll forever or burn the user's API quota.
  const [pollIntervalMs, setPollIntervalMs] = useState<2000 | 5000 | 10000>(2000);
  // Polling restarts at the fast rate whenever the job stops being active; compared during render.
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) setPollIntervalMs(2000);
  }
  useEffect(() => {
    if (!active) return;
    const t5 = setTimeout(() => setPollIntervalMs(5000), 30_000);
    const t10 = setTimeout(() => setPollIntervalMs(10000), 120_000);
    return () => {
      clearTimeout(t5);
      clearTimeout(t10);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    if (!documentId) {
      return startVisiblePolling(() => {
        startRefreshTransition(() => {
          router.refresh();
        });
      }, pollIntervalMs);
    }
    const controller = new AbortController();
    const stop = startVisiblePolling(async () => {
      const response = await fetch(
        `/api/upload/status?mode=job&documentId=${encodeURIComponent(documentId)}`,
        { cache: 'no-store', signal: controller.signal },
      );
      if (!response.ok) return;
      const payload = (await response.json()) as {
        documentStatus?: unknown;
        job?: Job | null;
      };
      if (controller.signal.aborted) return;
      const nextDocStatus = typeof payload.documentStatus === 'string'
        ? payload.documentStatus
        : propDocumentStatus;
      const nextJob = payload.job && typeof payload.job === 'object' ? payload.job : null;
      setPolledState({ sourceKey: propKey, job: nextJob, documentStatus: nextDocStatus });
      const nextPartial = nextDocStatus === 'partial' && !['queued', 'processing', 'retrying', 'completed'].includes(nextJob?.status || '');
      const nextStatus = nextPartial ? 'partial' : nextJob?.status || nextDocStatus;
      const stillActive = nextStatus === 'queued' || nextStatus === 'processing' || nextStatus === 'retrying';
      if (!stillActive) {
        const transitionKey = `${nextJob?.id ?? ''}:${nextStatus}:${nextDocStatus}`;
        if (refreshedTransitionRef.current !== transitionKey) {
          refreshedTransitionRef.current = transitionKey;
          startRefreshTransition(() => {
            router.refresh();
          });
        }
      }
    }, pollIntervalMs);
    return () => {
      controller.abort();
      stop();
    };
  }, [active, documentId, pollIntervalMs, propDocumentStatus, propKey, router]);

  // The queue drives processing. The browser only reads status; this offers a manual
  // resume when the job has not moved for longer than a queue delivery should take.
  const jobId = job?.id;
  const clock = useBrowserClock();
  // Recovery is offered only when the server's own lease_until deadline has passed. Elapsed time since
  // the last write proves nothing: a worker reading a long statement holds a live lease.
  const stalled = active && !waitingForUpload && canProcess && Boolean(jobId) &&
    manualRecoveryAvailable({status, leaseUntil: job?.lease_until, nextAttemptAt: job?.next_attempt_at, updatedAt: job?.updated_at}, clock);

  const startProcessing = useCallback(() => {
    if (!jobId || requestInFlight.current) return;
    requestInFlight.current = true;
    const timeout = createTimeoutSignal(30000);
    return fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: timeout.signal,
        body: JSON.stringify({
          jobId,
          ...((needsPassword || (needsInterpretation && password)) ? { password } : {}),
          ...((needsInterpretation||needsPassword)&&decimalSeparator?{decimal_separator:decimalSeparator}:{}),
          ...((needsInterpretation||needsPassword)&&statementLocale?{statement_locale:statementLocale}:{}),
          ...((needsInterpretation||needsPassword)&&amountConvention?{amount_convention:amountConvention}:{}),
          ...((needsInterpretation||needsPassword)&&statementDateOrder?{statement_date_order:statementDateOrder}:{}),
          ...((needsInterpretation||needsPassword)&&statementCurrency?{statement_currency:statementCurrency}:{}),
        }),
      }).then(async response=>{
      const rawText = await response.text().catch(() => '');
      let payload: Record<string, unknown> | null = null;
      try {
        payload = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
      } catch {
        payload = null;
      }
      if (!response.ok || !payload) {
        setRetryable(payload?.retryable !== false);
        const message = typeof payload?.error === 'string'
          ? payload.error
          : response.ok
            ? 'Unexpected response from processing server. Please try again.'
            : `Processing failed (HTTP ${response.status}). Please try again.`;
        throw new Error(message);
      }
      setError('');
      setPassword('');
      setPolledState(null);
      refreshedTransitionRef.current = null;
      setPollIntervalMs(2000);
      startRefreshTransition(() => {
        router.refresh();
      });
    }).catch(cause=>{
      setError(cause instanceof Error
        ? cause.message : 'Could not connect. Try again.');
    }).finally(()=>{
      timeout.cleanup();
      requestInFlight.current = false;
      setBusy(false);
    });
  }, [jobId, needsPassword, password, router,needsInterpretation,decimalSeparator,statementLocale,amountConvention,statementDateOrder,statementCurrency]);

  function resume(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setBusy(true);setError('');setRetryable(true);
    void startProcessing();
  }

  const title = monthlyLimitHit
    ? 'Monthly page limit reached'
    : needsPassword
      ? errorCode === 'invalid_password' ? 'Incorrect PDF password' : 'Password required'
      : recoveryExpired
        ? 'File expired'
        : ledgerWriteFailed
          ? "We couldn't save your transactions"
          : emptyExtraction
            ? 'Statement extraction could not finish'
            : sourceReview
              ? 'Source review needed'
              : needsInterpretation
                ? 'Confirm how to read this statement'
                : status === 'failed'
                  ? extractionBlocked ? 'Statement extraction could not finish' : 'Could not finish processing'
                  : 'Ready for processing';

  const calmStatusBadge = monthlyLimitHit
    ? 'Monthly page limit reached'
    : needsPassword
      ? 'Password required'
      : recoveryExpired
        ? 'File expired'
        : ledgerWriteFailed
          ? 'Save interrupted'
          : sourceReview || contactSupport
            ? 'Needs review'
            : sourceNeedsReplacement
              ? 'Upload required'
              : 'Paused';

  const explanation = monthlyLimitHit
    ? `This ${pageCount ? `${pageCount}-page ` : ''}statement exceeds the remaining monthly page allowance on your current plan. Upgrade your plan to unlock additional pages and finish saving this statement.`
    : needsPassword
      ? errorCode === 'invalid_password'
        ? 'That password did not unlock the PDF. Check the password from your bank and try again.'
        : 'This PDF is password-protected. Enter the password from your bank to unlock and process it.'
      : recoveryExpired
        ? (expiredFromErrorCode === 'password_required' || expiredFromErrorCode === 'invalid_password')
          ? 'This password-protected PDF expired before it was unlocked. Upload a fresh copy and enter its password to process it.'
          : 'The temporary recovery window for this file has ended. Upload a new copy of the original statement to process it.'
        : ledgerWriteFailed
          ? "Your statement was read, but a temporary issue interrupted saving. Try again below. This won't use any page credits."
          : sourceReview
            ? errorCode === 'local_financial_review_required'
              ? 'Bankverto could not verify the extracted transactions against the information printed on the statement. No transactions were finalized.'
              : extractionErrorHint(errorCode)
            : sourceNeedsReplacement
              ? (extractionErrorHint(errorCode) || 'No incomplete transactions were saved. This source needs a complete, consistent statement from your bank.')
              : contactSupport
                ? (extractionErrorHint(errorCode) || 'Saved processing progress could not be verified. Contact support with the job ID.')
              : needsInterpretation
                ? 'Check the original statement and confirm the setting below. Processing will validate the source again before completing.'
                : exhausted
                  ? 'The retry limit has been reached. Your original file remains available; contact support to investigate without uploading again.'
                  : recoverableAI
                    ? 'The extraction service is temporarily busy. Your file and saved progress remain available; resume without uploading again.'
                    : extractionBlocked
                      ? (extractionErrorHint(errorCode) || 'The financial rows could not be verified safely. Your source file remains available; retrying does not use additional page allowance.')
                      : 'Your statement is saved. Retry processing without uploading it again or using more of your page allowance.';

  const terminalIssueCard = Boolean(job && !waitingForUpload && ['failed', 'paused', 'awaiting_input'].includes(status));

  return (
    <section className="statement-progress bv-operate-journey">
      {partial&&canProcess&&documentId&&job&&<PartialDateCompletion key={documentId} documentId={documentId} jobId={job.id}/>}
      {partial&&!canProcess&&<p className="status warn">This statement is partial. Ask the uploader or a practice administrator to complete missing dates.</p>}
      {!sourceReview && !terminalIssueCard && (
        semanticStatus && documentId ? (
          <SemanticEnrichmentStatus
            documentId={documentId}
            status={semanticStatus}
            locked={semanticLocked}
            render={(ctrl) => (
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
                pageCount={pageCount}
                expiredFromErrorCode={expiredFromErrorCode}
                telemetry={job?{completedPages:job.completed_pages,totalPages:job.total_pages,currentPage:job.current_page,
                  lastCheckpointAt:job.last_checkpoint_at,lastWorkerHeartbeat:job.last_worker_heartbeat,leaseUntil:job.lease_until,blockedReason:job.blocked_reason}:null}
                semantic={{
                  state: semanticStatus.state,
                  consented: semanticStatus.consented,
                  skipped: semanticStatus.skipped,
                  remaining: semanticStatus.remaining,
                  locked: semanticLocked,
                  busy: ctrl.busy,
                  pending: ctrl.pending,
                  error: ctrl.error,
                  retriesExhausted: ctrl.retriesExhausted,
                  temporaryServiceIssue: ctrl.temporaryServiceIssue,
                  onResume: () => { void ctrl.resume(); },
                }}
                semanticExpected={semanticExpected}
              />
            )}
          />
        ) : (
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
            pageCount={pageCount}
            expiredFromErrorCode={expiredFromErrorCode}
            telemetry={job?{completedPages:job.completed_pages,totalPages:job.total_pages,currentPage:job.current_page,
              lastCheckpointAt:job.last_checkpoint_at,lastWorkerHeartbeat:job.last_worker_heartbeat,leaseUntil:job.lease_until,blockedReason:job.blocked_reason}:null}
            semanticExpected={semanticExpected}
          />
        )
      )}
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
      {!terminalIssueCard && error && (
        <div role="alert" className="status warn" style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span>{error}</span>
          {canProcess && jobId && retryable && (
            <form onSubmit={resume} style={{ margin: 0 }}>
              <button className="btn" disabled={pending}>{pending ? 'Retrying…' : 'Retry now'}</button>
            </form>
          )}
        </div>
      )}
      {stalled && !error && (() => {
        const saved = typeof job?.completed_pages === 'number' && Number.isFinite(job.completed_pages) && job.completed_pages >= 0
          ? job.completed_pages
          : null;
        const total = typeof job?.total_pages === 'number' && job.total_pages > 0 ? job.total_pages : null;
        const resumePage = saved !== null ? Math.min(total ?? saved + 1, saved + 1) : null;
        const stalledCopy = status === 'queued'
          ? (resumePage ? `Waiting to resume from page ${resumePage}. Saved progress is kept.` : 'Waiting to resume. Saved progress is kept.')
          : (resumePage ? `Resuming automatically from page ${resumePage}. Saved progress is kept.` : 'Resuming automatically. Saved progress is kept.');
        return (
          <form onSubmit={resume} className="status warn" style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span>{stalledCopy}</span>
            <button className="btn" disabled={pending}>{pending ? 'Resuming…' : 'Resume processing'}</button>
          </form>
        );
      })()}
      {terminalIssueCard && job && (
        <div className="card">
          {!ledgerWriteFailed && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
              <span className="pill-tag">{calmStatusBadge}</span>
            </div>
          )}
          <h2>{title}</h2>
          <p className="muted">{explanation}</p>
          {monthlyLimitHit ? (
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              {quotaAvailableNow && canProcess ? (
                <form onSubmit={resume} className="statement-resume" style={{ margin: 0 }}>
                  <button className="btn primary" disabled={pending}>{pending ? 'Starting…' : 'Retry processing now'}</button>
                </form>
              ) : (
                <>
                  <Link className="btn primary" href={upgradeHref}>Upgrade plan</Link>
                  {canProcess && (
                    <form onSubmit={resume} className="statement-resume" style={{ margin: 0 }}>
                      <button className="btn" disabled={pending}>{pending ? 'Checking allowance…' : 'I upgraded, retry processing'}</button>
                    </form>
                  )}
                </>
              )}
            </div>
          ) : errorCode === 'upload_incomplete' || (recoveryExpired && canProcess) ? (
            <div style={{ marginTop: 12 }}>
              <Link className="btn primary" href={uploadHref}>Upload statement again</Link>
            </div>
          ) : !canProcess ? (
            <p className="muted">
              {sourceReview ? 'Ask the uploader or a practice administrator to contact format support.' : 'Ask the uploader or a practice administrator to resume this statement.'}
            </p>
          ) : sourceReview ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
              {canRetryVision && (
                <form onSubmit={resume} className="statement-resume">
                  <button className="btn primary" disabled={pending}>{pending ? 'Retrying…' : 'Retry extraction'}</button>
                </form>
              )}
              {documentId ? <FormatSupportUpload documentId={documentId}/> : <Link className="btn" href={supportHref}>Get format support</Link>}
            </div>
          ) : exhausted || contactSupport ? (
            <div style={{ marginTop: 12 }}>
              <Link className="btn" href={supportHref}>Contact support</Link>
            </div>
          ) : sourceNeedsReplacement ? (
            <div style={{ marginTop: 12 }}>
              <Link className="btn primary" href={uploadHref}>Upload statement again</Link>
            </div>
          ) : (
            <form onSubmit={resume} className="statement-resume">
              {(needsInterpretation||needsPassword)&&<>
                {needsInterpretation && <>
                <label>Date order
                  <select value={statementDateOrder} onChange={event=>setStatementDateOrder(event.target.value)} required={['ambiguous_date_order','inconsistent_date_order'].includes(errorCode||'')}>
                    <option value="">Use printed evidence</option><option value="DMY">Day / month / year</option><option value="MDY">Month / day / year</option>
                  </select>
                </label>
                <label>Statement currency
                  <select value={statementCurrency} onChange={event=>setStatementCurrency(event.target.value)} required={['local_currency_review_required','contradictory_amount_currency'].includes(errorCode||'')}>
                    <option value="">Confirm from the original</option>
                    {STATEMENT_CURRENCIES.map(code=><option key={code} value={code}>{code} — {currencyNames.of(code)||code}</option>)}
                  </select>
                </label>
                <label>Statement language
                  <select value={statementLocale} onChange={event=>setStatementLocale(event.target.value)} required={errorCode==='ambiguous_date_locale'}>
                    <option value="">Use printed evidence</option>
                    {STATEMENT_LANGUAGES.map(code=><option key={code} value={code}>{languageNames.of(code)||code}</option>)}
                  </select>
                </label>
                <label>Decimal separator
                  <select value={decimalSeparator} onChange={event=>setDecimalSeparator(event.target.value)} required={errorCode==='ambiguous_amount_format'}>
                    <option value="">Use printed evidence</option><option value=".">Dot — 1234.56</option><option value=",">Comma — 1234,56</option>
                  </select>
                </label>
                <label>Meaning of positive amounts
                  <select value={amountConvention} onChange={event=>setAmountConvention(event.target.value)} required={errorCode==='amount_direction_requires_review'}>
                    <option value="">Use printed evidence</option><option value="positive_credit">Money received / credit</option><option value="positive_debit">Money paid / debit (including card purchases)</option>
                  </select>
                </label>
                </>}
                <label>
                  {needsPassword?'PDF password':'PDF password (if encrypted)'}
                  <input
                    type="password"
                    autoComplete="off"
                    autoFocus={needsPassword}
                    required={needsPassword && !needsInterpretation}
                    maxLength={512}
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                  />
                </label>
              </>}
              <button className="btn primary" disabled={pending}>
                {pending
                  ? (needsPassword ? 'Unlocking…' : ledgerWriteFailed ? 'Saving…' : 'Starting…')
                  : needsPassword ? 'Unlock and process'
                  : ledgerWriteFailed ? 'Try again'
                  : needsInterpretation ? 'Confirm and resume'
                  : recoverableAI ? 'Resume processing'
                  : extractionBlocked ? 'Retry extraction' : 'Start processing'}
              </button>
            </form>
          )}
          {errorCode && (
            <details style={{ marginTop: 14 }}>
              <summary className="field-hint" style={{ cursor: 'pointer' }}>Technical details</summary>
              <p className="field-hint" style={{ marginTop: 6, marginBottom: 0 }}>
                Code: {errorCode}
                {job.error_message ? `: ${job.error_message}` : ''}
              </p>
            </details>
          )}
          {error && <p role="alert" className="status warn" style={{ marginTop: 10 }}>{error}</p>}
        </div>
      )}
    </section>
  );
}
