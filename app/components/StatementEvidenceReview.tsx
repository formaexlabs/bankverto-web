'use client';
import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {formatCurrencyDecimal} from '@/lib/decimal-format';
import {createTimeoutSignal} from '@/lib/abort-signal';
import type {PendingStatementRow,RowSuggestion} from '@/lib/statement-evidence';

const MISSING_FIELD_PILLS: Record<string, string> = {
  transaction_date: 'Date missing',
  direction: 'Debit/Credit missing',
  amount: 'Amount missing',
  description: 'Description missing',
  column_roles: 'Columns need confirmation',
};

function CompleteRow({
  row,
  documentId,
  canComplete,
  modelExtracted,
  isGrid,
  onDismissed,
  suggestion,
}: {
  suggestion?: RowSuggestion;
  row: PendingStatementRow;
  documentId: string;
  canComplete: boolean;
  modelExtracted: boolean;
  isGrid: boolean;
  onDismissed: (sequence: number) => void;
}) {
  const router = useRouter();
  const [isRefreshing, startRefreshTransition] = useTransition();
  const fields = row.review_pending_fields;
  const [date, setDate] = useState('');
  const [direction, setDirection] = useState('');
  const [confirmColumns, setConfirmColumns] = useState(false);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const pending = busy || dismissing || isRefreshing;

  async function complete(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setBusy(true);
    setError('');
    const timeout = createTimeoutSignal(30000);
    try {
      const response = await fetch('/api/statement-review-row', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: timeout.signal,
        body: JSON.stringify({
          documentId,
          sequence: row.statement_sequence,
          date: fields.includes('transaction_date') ? date : null,
          direction: fields.includes('direction') ? direction : null,
          modelExtracted,
          description: fields.includes('description') ? description : null,
          amount: fields.includes('amount') ? amount : null,
          confirmColumns,
          reason,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'The source row could not be completed.');
      setSaved(true);
      startRefreshTransition(() => {
        router.refresh();
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not complete this row.');
    } finally {
      timeout.cleanup();
      setBusy(false);
    }
  }

  async function dismiss() {
    if (pending) return;
    setDismissing(true);
    setError('');
    const timeout = createTimeoutSignal(30000);
    try {
      const response = await fetch('/api/statement-review-row', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: timeout.signal,
        body: JSON.stringify({action: 'dismiss', documentId, sequence: row.statement_sequence}),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'The source row could not be dismissed.');
      onDismissed(row.statement_sequence);
      startRefreshTransition(() => {
        router.refresh();
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not dismiss this row.');
    } finally {
      timeout.cleanup();
      setDismissing(false);
    }
  }

  if (saved) return <p className="status" role="status">Row {row.statement_sequence} confirmed and saved.</p>;

  const missingPills = fields.map((f) => MISSING_FIELD_PILLS[f]).filter(Boolean);
  const metaParts = [
    row.transaction_date
      ? row.transaction_date
      : row.extraction_evidence?.printed_transaction_date
        ? `Printed: ${row.extraction_evidence.printed_transaction_date}`
        : null,
    row.direction ? (row.direction === 'credit' ? 'Credit' : 'Debit') : null,
    row.amount !== null ? formatCurrencyDecimal(row.amount, row.currency) : null,
  ].filter(Boolean);

  return (
    <article className="caldera-review-card">
      <div className="caldera-review-row-top">
        <div className="caldera-review-identity">
          <div className="caldera-review-title-line">
            <strong>Row {row.statement_sequence}</strong>
            {row.source_page ? (
              <span className="muted">
                {isGrid ? 'Chunk ' : 'Page '}
                {row.source_page}
              </span>
            ) : null}
            {metaParts.length > 0 && <span className="caldera-review-meta">{metaParts.join(' · ')}</span>}
          </div>
          <p className="caldera-review-narration">
            {row.merchant_raw || row.description || 'Description not established'}
          </p>
        </div>
        {missingPills.length > 0 && (
          <div className="caldera-review-pills">
            {missingPills.map((label) => (
              <span key={label} className="caldera-review-pill">
                {label}
              </span>
            ))}
          </div>
        )}
      </div>

      {canComplete ? (
        <form onSubmit={complete} className="caldera-review-form">
          {suggestion && modelExtracted && (
            <div className="caldera-review-suggestion">
              <span>
                The running balance implies a <strong>{suggestion.direction} of {formatCurrencyDecimal(suggestion.amount, row.currency)}</strong>. Check it against your statement.
              </span>
              <button
                type="button"
                className="btn small quiet"
                disabled={pending}
                onClick={() => {
                  setAmount(suggestion.amount);
                  if (fields.includes('direction')) setDirection(suggestion.direction);
                }}
              >
                Use this value
              </button>
            </div>
          )}
          <div className="caldera-review-fields">
            {fields.includes('transaction_date') && (
              <label className="caldera-review-field">
                <span>Transaction date</span>
                <input
                  type="date"
                  min="1800-01-01"
                  max="2200-12-31"
                  required
                  value={date}
                  disabled={pending}
                  onChange={(event) => setDate(event.target.value)}
                />
              </label>
            )}
            {fields.includes('direction') && (
              <label className="caldera-review-field">
                <span>Type</span>
                <select required value={direction} disabled={pending} onChange={(event) => setDirection(event.target.value)}>
                  <option value="">Choose direction</option>
                  <option value="debit">Money paid (Debit)</option>
                  <option value="credit">Money received (Credit)</option>
                </select>
              </label>
            )}
            {modelExtracted && fields.includes('description') && (
              <label className="caldera-review-field">
                <span>Description</span>
                <input
                  required
                  maxLength={1500}
                  value={description}
                  disabled={pending}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </label>
            )}
            {modelExtracted && fields.includes('amount') && (
              <label className="caldera-review-field">
                <span>Amount</span>
                <input
                  required
                  inputMode="decimal"
                  pattern="[0-9]{1,16}([.][0-9]{1,4})?"
                  placeholder="0.00"
                  value={amount}
                  disabled={pending}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </label>
            )}
            <label className="caldera-review-field caldera-review-note">
              <span>Verification note</span>
              <input
                required
                minLength={10}
                maxLength={500}
                placeholder="Verified against original PDF"
                value={reason}
                disabled={pending}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          </div>
          {fields.includes('column_roles') && (
            <label className="caldera-review-checkbox">
              <input
                type="checkbox"
                required
                checked={confirmColumns}
                disabled={pending}
                onChange={(event) => setConfirmColumns(event.target.checked)}
              />
              I checked the assigned date, description and amount columns against the original.
            </label>
          )}
          <div className="caldera-review-actions">
            <button type="button" className="btn small quiet" disabled={pending} onClick={dismiss}>
              {dismissing ? 'Dismissing…' : 'Dismiss'}
            </button>
            <button className="btn primary small" disabled={pending}>
              {busy ? 'Saving…' : isRefreshing ? 'Updating…' : 'Confirm row'}
            </button>
          </div>
        </form>
      ) : (
        <p className="muted" style={{margin: 0, fontSize: 13}}>
          Ask the uploader or a workspace administrator to confirm these source fields.
        </p>
      )}
      {error && (
        <p role="alert" className="status warn" style={{margin: 0}}>
          {error}
        </p>
      )}
    </article>
  );
}

export default function StatementEvidenceReview({
  documentId,
  rows,
  total,
  verified,
  canComplete,
  checks,
  expiresAt,
  modelExtracted = false,
  isGrid = false,
  missingBalanceDelta = null,
  suggestions = {},
}: {
  suggestions?: Record<number, RowSuggestion>;
  documentId: string;
  rows: PendingStatementRow[];
  total: number;
  verified: number;
  canComplete: boolean;
  checks: string[];
  expiresAt?: string;
  modelExtracted?: boolean;
  isGrid?: boolean;
  missingBalanceDelta?: string | null;
}) {
  const router = useRouter();
  const [isRefreshing, startRefreshTransition] = useTransition();
  const [visibleRows, setVisibleRows] = useState<PendingStatementRow[]>(rows);
  const [dismissingAll, setDismissingAll] = useState(false);
  const [headerError, setHeaderError] = useState('');

  // New rows from the server replace the local list; compared during render rather than in an effect.
  const [sourceRows, setSourceRows] = useState(rows);
  if (sourceRows !== rows) {
    setSourceRows(rows);
    setVisibleRows(rows);
  }

  if (visibleRows.length === 0) return null;

  const remainingTotal = Math.max(visibleRows.length, total - (rows.length - visibleRows.length));

  async function dismissAll() {
    if (dismissingAll || isRefreshing) return;
    setDismissingAll(true);
    setHeaderError('');
    const timeout = createTimeoutSignal(30000);
    try {
      const response = await fetch('/api/statement-review-row', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: timeout.signal,
        body: JSON.stringify({action: 'dismiss', documentId, dismissAll: true}),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Could not dismiss review items.');
      setVisibleRows([]);
      startRefreshTransition(() => {
        router.refresh();
      });
    } catch (cause) {
      setHeaderError(cause instanceof Error ? cause.message : 'Could not dismiss review items.');
    } finally {
      timeout.cleanup();
      setDismissingAll(false);
    }
  }

  return (
    <section className="card caldera-review-section">
      <div className="caldera-review-head">
        <div>
          <h2 style={{margin: 0}}>
            {remainingTotal} {remainingTotal === 1 ? 'row needs' : 'rows need'} quick verification
          </h2>
          <p className="muted" style={{margin: '4px 0 0', fontSize: 13}}>
            Confirm unclear values from your original statement or dismiss non-transaction items
            {expiresAt ? ` (source available until ${expiresAt.slice(0, 10)})` : ''}.
          </p>
        </div>
        <div className="caldera-review-head-actions">
          <span className="pill-tag">
            {verified} verified · {remainingTotal} pending
          </span>
          {missingBalanceDelta && (
            <span className="caldera-review-delta">Balance gap: {missingBalanceDelta}</span>
          )}
          {canComplete && visibleRows.length > 1 && (
            <button
              type="button"
              className="btn small quiet"
              disabled={dismissingAll || isRefreshing}
              onClick={dismissAll}
            >
              {dismissingAll ? 'Dismissing…' : 'Dismiss all'}
            </button>
          )}
        </div>
      </div>
      {checks.length > 0 && (
        <ul style={{margin: 0, paddingLeft: 18, fontSize: 13}}>
          {checks.map((check) => (
            <li key={check}>{check}</li>
          ))}
        </ul>
      )}
      {headerError && (
        <p role="alert" className="status warn" style={{margin: 0}}>
          {headerError}
        </p>
      )}
      <div className="caldera-review-list">
        {visibleRows.map((row) => (
          <CompleteRow
            key={documentId + ':' + row.statement_sequence}
            documentId={documentId}
            row={row}
            suggestion={suggestions[row.statement_sequence]}
            canComplete={canComplete}
            modelExtracted={modelExtracted}
            isGrid={isGrid}
            onDismissed={(sequence) =>
              setVisibleRows((current) => current.filter((item) => item.statement_sequence !== sequence))
            }
          />
        ))}
      </div>
    </section>
  );
}
