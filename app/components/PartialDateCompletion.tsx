'use client';
import {useEffect, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';

type Missing = {
  position: number;
  description: string;
  amount: string;
  currency: string;
  direction: string;
  running_balance: string;
  date: string;
};
type Draft = {total: number; verified: number; missing: Missing[]};

async function action(body: Record<string, unknown>, signal?: AbortSignal) {
  const response = await fetch('/api/partial-dates', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
    signal: signal || AbortSignal.timeout(30000),
  });
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || 'The draft could not be updated.');
  return payload;
}

function MissingDate({
  row,
  documentId,
  onSaved,
  onDismissed,
}: {
  row: Missing;
  documentId: string;
  onSaved: (position: number, date: string) => void;
  onDismissed: (position: number) => void;
}) {
  const [date, setDate] = useState(row.date);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [error, setError] = useState('');
  const pending = busy || dismissing;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setBusy(true);
    setError('');
    try {
      await action({action: 'complete', documentId, position: row.position, date, reason});
      onSaved(row.position, date);
      setReason('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Date could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function dismiss() {
    if (pending) return;
    setDismissing(true);
    setError('');
    try {
      await action({action: 'dismiss', documentId, position: row.position});
      onDismissed(row.position);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Item could not be dismissed.');
    } finally {
      setDismissing(false);
    }
  }

  return (
    <form onSubmit={save} className="caldera-review-card caldera-review-form">
      <div className="caldera-review-row-top">
        <div className="caldera-review-identity">
          <div className="caldera-review-title-line">
            <strong>Row {row.position}</strong>
            <span className="caldera-review-meta">
              {row.amount} {row.currency} · {row.direction} · bal {row.running_balance}
            </span>
          </div>
          <p className="caldera-review-narration">{row.description}</p>
        </div>
        <div className="caldera-review-pills">
          <span className="caldera-review-pill">Date missing</span>
        </div>
      </div>

      <div className="caldera-review-fields">
        <label className="caldera-review-field">
          <span>Transaction date</span>
          <input
            aria-label={'Date for source row ' + row.position}
            type="date"
            required
            disabled={pending}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <label className="caldera-review-field caldera-review-note">
          <span>Verification note</span>
          <input
            required
            minLength={10}
            maxLength={500}
            disabled={pending}
            placeholder="Verified against original PDF"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      </div>

      <div className="caldera-review-actions">
        <button type="button" className="btn small quiet" disabled={pending} onClick={dismiss}>
          {dismissing ? 'Dismissing…' : 'Dismiss'}
        </button>
        <button className="btn primary small" disabled={pending}>
          {busy ? 'Saving…' : 'Confirm row'}
        </button>
      </div>

      {row.date && (
        <p className="field-hint" style={{margin: 0}}>
          Saved date: {row.date}. Draft until processing finishes.
        </p>
      )}
      {error && (
        <p role="alert" className="status warn" style={{margin: 0}}>
          {error}
        </p>
      )}
    </form>
  );
}

export default function PartialDateCompletion({documentId, jobId}: {documentId: string; jobId: string}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dismissingAll, setDismissingAll] = useState(false);
  const pending = busy || dismissingAll || isPending;

  useEffect(() => {
    const controller = new AbortController();
    action({action: 'read', documentId}, controller.signal)
      .then(setDraft)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Draft unavailable.');
      });
    return () => controller.abort();
  }, [documentId]);

  async function resume() {
    if (pending) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/process', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({jobId}),
        signal: AbortSignal.timeout(30000),
      });
      const payload = await response.json();
      if (!response.ok) throw Error(payload.error || 'Processing could not resume.');
      startTransition(() => {
        router.refresh();
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Processing could not resume.');
    } finally {
      setBusy(false);
    }
  }

  async function dismissAll() {
    if (pending) return;
    setDismissingAll(true);
    setError('');
    try {
      await action({action: 'dismiss', documentId, dismissAll: true});
      setDraft((current) => (current ? {...current, missing: []} : current));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not dismiss items.');
    } finally {
      setDismissingAll(false);
    }
  }

  return (
    <section className="card caldera-review-section">
      <div className="caldera-review-head">
        <div>
          <h2 style={{margin: 0}}>Partial statement — dates need completion</h2>
          <p className="muted" style={{margin: '4px 0 0', fontSize: 13}}>
            Nothing can be exported until every missing date is supplied or dismissed and required enrichment finishes. Amounts, directions and balances cannot be changed here.
          </p>
        </div>
        {draft && (
          <div className="caldera-review-head-actions">
            <span className="pill-tag">
              {draft.verified} verified · {draft.missing.length} pending
            </span>
            {draft.missing.length > 1 && (
              <button type="button" className="btn small quiet" disabled={pending} onClick={dismissAll}>
                {dismissingAll ? 'Dismissing…' : 'Dismiss all'}
              </button>
            )}
          </div>
        )}
      </div>

      {draft ? (
        <>
          {draft.missing.length > 0 && (
            <div className="caldera-review-list">
              {draft.missing.map((row) => (
                <MissingDate
                  key={row.position}
                  row={row}
                  documentId={documentId}
                  onSaved={(position, date) =>
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            missing: current.missing.map((item) =>
                              item.position === position ? {...item, date} : item,
                            ),
                          }
                        : current,
                    )
                  }
                  onDismissed={(position) =>
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            missing: current.missing.filter((item) => item.position !== position),
                          }
                        : current,
                    )
                  }
                />
              ))}
            </div>
          )}
          <div className="caldera-review-actions">
            <button
              className="btn primary"
              disabled={pending || draft.missing.some((row) => !row.date)}
              onClick={resume}
            >
              {busy ? 'Starting…' : isPending ? 'Updating…' : 'Validate and resume required enrichment'}
            </button>
          </div>
        </>
      ) : (
        <p className="muted" style={{margin: 0}}>
          Loading draft…
        </p>
      )}
      {error && (
        <p role="alert" className="status warn" style={{margin: 0}}>
          {error}
        </p>
      )}
    </section>
  );
}
