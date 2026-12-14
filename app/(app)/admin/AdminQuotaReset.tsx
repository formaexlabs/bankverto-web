'use client';

import {useState} from 'react';

type ResetResult = {
  periodStart: string;
  resetAt: string;
  resetCount: number;
  auditRecorded: boolean;
};

export default function AdminQuotaReset() {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ResetResult | null>(null);

  async function executeReset() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/reset-quotas', {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof payload.error === 'string' ? payload.error : 'Could not reset user quotas.');
      }
      setResult({
        periodStart: String(payload.periodStart ?? ''),
        resetAt: String(payload.resetAt ?? ''),
        resetCount: typeof payload.resetCount === 'number' ? payload.resetCount : 0,
        auditRecorded: Boolean(payload.auditRecorded),
      });
      setConfirming(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset user quotas.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="admin-quota-reset-heading"
      style={{
        margin: '0 0 var(--space-6, 1.5rem)',
        padding: 'var(--space-6, 1.5rem)',
        background: 'var(--color-paper, #f7f6f2)',
        border: 'var(--border-hairline, 1px solid rgba(7, 6, 7, 0.1))',
        borderRadius: 'var(--radius-app-panel, 18px)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 'var(--space-4, 1rem)',
        }}
      >
        <div style={{maxWidth: '62ch'}}>
          <p className="eyebrow" style={{margin: 0}}>
            Quota administration
          </p>
          <h2
            id="admin-quota-reset-heading"
            style={{
              margin: 'var(--space-1, 0.25rem) 0 0',
              color: 'var(--color-ink, #070607)',
              fontSize: '19px',
              fontWeight: 600,
              letterSpacing: '-0.02em',
            }}
          >
            Reset All User Quotas
          </h2>
          <p
            style={{
              margin: 'var(--space-2, 0.5rem) 0 0',
              color: 'var(--color-muted, #575552)',
              fontSize: '14px',
              lineHeight: 1.55,
            }}
          >
            Waives current-month consumed statement and page counters for all non-admin Personal and CA workspaces by
            stamping <code>quota_reset_at</code>. Active subscriptions, billing cycle dates, and PAYG credit balances
            remain untouched.
          </p>
        </div>

        {!confirming && (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setError('');
              setConfirming(true);
            }}
            style={{minHeight: '44px', flexShrink: 0}}
          >
            Reset All User Quotas
          </button>
        )}
      </div>

      {confirming && (
        <div
          role="region"
          aria-label="Confirm quota reset"
          style={{
            marginTop: 'var(--space-4, 1rem)',
            padding: 'var(--space-4, 1rem)',
            background: 'var(--surface-warn-tint, rgba(242, 239, 137, 0.35))',
            border: 'var(--border-strong, 1px solid rgba(7, 6, 7, 0.2))',
            borderRadius: 'var(--radius-input, 12px)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-3, 0.75rem)',
          }}
        >
          <p
            style={{
              margin: 0,
              color: 'var(--color-ink, #070607)',
              fontSize: '14px',
              fontWeight: 500,
            }}
          >
            Confirm resetting current-period usage to 0 for all non-admin users? This writes an audit entry.
          </p>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2, 0.5rem)'}}>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => setConfirming(false)}
              style={{minHeight: '44px'}}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() => void executeReset()}
              style={{
                minHeight: '44px',
                background: 'var(--color-danger, #dc2626)',
                borderColor: 'var(--color-danger, #dc2626)',
              }}
            >
              {busy ? 'Resetting…' : 'Confirm Reset'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          style={{
            margin: 'var(--space-4, 1rem) 0 0',
            color: 'var(--color-danger, #dc2626)',
            fontSize: '14px',
            fontWeight: 500,
          }}
        >
          {error}
        </p>
      )}

      {result && (
        <p
          role="status"
          style={{
            margin: 'var(--space-4, 1rem) 0 0',
            color: 'var(--color-verified, #16a34a)',
            fontSize: '14px',
            fontWeight: 500,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          Reset complete for period {result.periodStart}: {result.resetCount.toLocaleString('en-IN')} usage{' '}
          {result.resetCount === 1 ? 'record' : 'records'} waived at {result.resetAt}
          {result.auditRecorded ? ' (audit log recorded).' : ' (audit log warning).'}
        </p>
      )}
    </section>
  );
}
