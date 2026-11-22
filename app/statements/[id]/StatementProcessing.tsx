'use client';
import {extractionErrorHint,isExtractionFailure,isLegacyLayoutProviderError,needsSourceConfirmation,needsPrivateSourceReview} from '@/lib/processing-errors';
import {STATEMENT_CURRENCIES} from '@/lib/statement-currencies';
import {STATEMENT_LANGUAGES} from '@/lib/statement-languages';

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

const languageNames=new Intl.DisplayNames(['en'],{type:'language'});
const currencyNames=new Intl.DisplayNames(['en'],{type:'currency'});

export default function StatementProcessing({
  job, documentStatus, documentId, canProcess, resumeUploadHref, uploadHref,
  supportHref = '/support',
}: Props) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [decimalSeparator,setDecimalSeparator]=useState('');
  const [statementLocale,setStatementLocale]=useState('');
  const [amountConvention,setAmountConvention]=useState('');
  const [statementDateOrder,setStatementDateOrder]=useState('');
  const [statementCurrency,setStatementCurrency]=useState('');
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
  const needsInterpretation=['ambiguous_amount_format','ambiguous_date_locale','amount_direction_requires_review'].includes(errorCode||'')||needsSourceConfirmation(errorCode);
  const emptyExtraction = status === 'failed' && errorCode === 'no_transactions_detected';
  const sourceReview=status==='failed'&&(needsPrivateSourceReview(errorCode) || emptyExtraction);
  const canRetryGemma = sourceReview && (errorCode === 'local_financial_review_required' || emptyExtraction) && canProcess && (job?.attempts || 0) < 5;
  const recoveryExpired = errorCode === 'recovery_window_expired';
  const recoverableAI = isRecoverableAIProviderError(errorCode);
  const extractionBlocked = isExtractionFailure(errorCode);
  const sourceNeedsReplacement = needsReplacementSource(errorCode);
  const exhausted = (job?.attempts || 0) >= 5 && !recoverableAI && !needsPassword && !needsInterpretation && !isLegacyLayoutProviderError(errorCode);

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
          ...(needsPassword||needsInterpretation&&password ? { password } : {}),
          ...((needsInterpretation||needsPassword)&&decimalSeparator?{decimal_separator:decimalSeparator}:{}),
          ...((needsInterpretation||needsPassword)&&statementLocale?{statement_locale:statementLocale}:{}),
          ...((needsInterpretation||needsPassword)&&amountConvention?{amount_convention:amountConvention}:{}),
          ...((needsInterpretation||needsPassword)&&statementDateOrder?{statement_date_order:statementDateOrder}:{}),
          ...((needsInterpretation||needsPassword)&&statementCurrency?{statement_currency:statementCurrency}:{}),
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
  }, [jobId, needsPassword, password, router,needsInterpretation,decimalSeparator,statementLocale,amountConvention,statementDateOrder,statementCurrency]);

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

  const title = emptyExtraction ? 'Statement extraction could not finish' : sourceReview ? 'Source review needed' : recoveryExpired ? 'Recovery window expired' : needsInterpretation ? 'Confirm how to read this statement' : needsPassword
    ? 'This PDF needs its password'
    : status === 'failed'
      ? extractionBlocked ? 'Statement extraction could not finish'
        : 'Resume statement processing'
      : 'Ready for processing';

  const explanation = sourceReview
    ? errorCode === 'local_financial_review_required'
      ? 'Bankverto could not verify the extracted transactions against the information printed on the statement. No transactions were finalized.'
      : extractionErrorHint(errorCode)
    : recoveryExpired
    ? 'The recovery window has ended. Upload a new copy of the original statement to process it.'
    : sourceNeedsReplacement
    ? 'No incomplete transactions were saved. This source needs a complete, internally consistent replacement from the bank. Retrying the same file cannot recover missing or conflicting financial evidence.'
    : needsInterpretation
    ? 'Check the original statement and confirm the requested setting. Processing will validate the source again before completing.'
    : exhausted
    ? 'The retry limit has been reached. Your original file and saved progress remain available. Contact support to investigate without uploading again.'
    : needsPassword
      ? errorCode === 'invalid_password'
        ? 'That password did not unlock the PDF. Check it and try again.'
        : 'Enter the password provided by your bank to read this PDF.'
      : recoverableAI
        ? 'The processing provider is temporarily unavailable. Your file and saved progress remain available; resume without uploading it again.'
        : extractionBlocked
          ? 'The financial rows could not be verified safely. No incomplete transactions were saved. Your source file remains available; retrying does not use additional page allowance.'
          : 'Your statement is saved. Retry processing without uploading it again or using more of your page allowance.';

  return (
    <section className="statement-progress bv-operate-journey">
      {partial&&canProcess&&documentId&&job&&<PartialDateCompletion key={documentId} documentId={documentId} jobId={job.id}/>}
      {partial&&!canProcess&&<p className="status warn">This statement is partial. Ask the uploader or a practice administrator to complete missing dates.</p>}
      {!sourceReview && <ProcessingStatus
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
      />}
      {status==='failed'&&!sourceReview&&canProcess&&documentId&&<FormatSupportUpload documentId={documentId}/>}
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
      {job && !waitingForUpload && ['failed', 'awaiting_input'].includes(status) && (
        <div className="card">
          <h2>{title}</h2>
          <p className="muted">{explanation}</p>
          {canRetryGemma && <form onSubmit={resume} className="statement-resume">
            <button className="btn" disabled={busy}>{busy ? 'Starting…' : emptyExtraction ? 'Retry at higher detail' : 'Retry with Gemma'}</button>
          </form>}
          {!sourceReview&&extractionErrorHint(errorCode)&&<p className="status warn" role="note"><code>{errorCode}</code>: {extractionErrorHint(errorCode)}</p>}
          {errorCode === 'upload_incomplete' || (recoveryExpired && canProcess)
            ? <Link className="btn" href={uploadHref}>Start a new upload</Link>
            : !canProcess
              ? <p className="muted">
                  {sourceReview ? 'Ask the uploader or a practice administrator to contact format support.' : 'Ask the uploader or a practice administrator to resume this statement.'}
                </p>
              : sourceReview
                ? documentId ? <FormatSupportUpload documentId={documentId}/> : <Link className="btn" href={supportHref}>Get format support</Link>
              : exhausted
                ? <Link className="btn" href={supportHref}>Contact support</Link>
                : sourceNeedsReplacement
                  ? <Link className="btn" href={uploadHref}>Upload a complete, consistent statement</Link>
                : (
                  <form onSubmit={resume} className="statement-resume">
                    {(needsInterpretation||needsPassword)&&<>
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
                    {(needsPassword||needsInterpretation) && (
                      <label>
                        {needsPassword?'PDF password':'PDF password (if encrypted)'}
                        <input
                          type="password"
                          autoComplete="off"
                          autoFocus={needsPassword}
                          required={needsPassword}
                          maxLength={512}
                          value={password}
                          onChange={event => setPassword(event.target.value)}
                        />
                      </label>
                    )}
                    <button className="btn" disabled={busy}>
                      {busy ? 'Starting…' : needsPassword ? 'Unlock and resume'
                        : needsInterpretation ? 'Confirm and resume'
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
