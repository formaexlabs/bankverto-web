'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {formatDateTime} from '@/lib/display-date';
import styles from './AdminWorkspace.module.css';

export type LastQuotaReset = {
  createdAt: string;
  periodStart: string | null;
  resetCount: number | null;
};

type ResetResult = {
  periodStart: string;
  resetAt: string;
  resetCount: number;
  auditRecorded: boolean;
};

export default function AdminQuotaReset({lastReset = null}: {lastReset?: LastQuotaReset | null}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ResetResult | null>(null);
  const [latestReset, setLatestReset] = useState<LastQuotaReset | null>(lastReset);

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
      const nextResult: ResetResult = {
        periodStart: String(payload.periodStart ?? ''),
        resetAt: String(payload.resetAt ?? ''),
        resetCount: typeof payload.resetCount === 'number' ? payload.resetCount : 0,
        auditRecorded: Boolean(payload.auditRecorded),
      };
      setResult(nextResult);
      setLatestReset({
        createdAt: nextResult.resetAt,
        periodStart: nextResult.periodStart,
        resetCount: nextResult.resetCount,
      });
      setConfirming(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset user quotas.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="workspace-card" aria-labelledby="admin-quota-reset-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeadingGroup}>
          <p className="eyebrow">Quota administration</p>
          <h2 id="admin-quota-reset-heading">Reset All User Quotas</h2>
          <p className={styles.sectionCopy}>
            Waives current-month statement and page counters for all non-admin Personal and CA workspaces. Active
            subscription plans, billing cycle dates, and PAYG credit balances remain untouched.
          </p>
        </div>

        {!confirming && (
          <button
            type="button"
            className="btn primary capsule"
            onClick={() => {
              setError('');
              setConfirming(true);
            }}
          >
            Reset All User Quotas
          </button>
        )}
      </div>

      <div className={`workspace-well ${styles.resetMeta}`}>
        <span className="pill-tag">Last reset</span>
        {latestReset ? (
          <span className={styles.tabular}>
            {formatDateTime(latestReset.createdAt)}
            {latestReset.resetCount !== null
              ? ` · ${latestReset.resetCount.toLocaleString('en-IN')} ${latestReset.resetCount === 1 ? 'row' : 'rows'} waived`
              : ''}
            {latestReset.periodStart ? ` · Period ${latestReset.periodStart}` : ''}
          </span>
        ) : (
          <span>No monthly reset recorded yet.</span>
        )}
      </div>

      {confirming && (
        <div role="region" aria-label="Confirm quota reset" className={styles.confirmBox}>
          <p className={styles.confirmText}>
            Confirm resetting current-period usage to 0 for all non-admin users? This writes an audit entry.
          </p>
          <div className={styles.confirmActions}>
            <button
              type="button"
              className="capsule"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`capsule ${styles.dangerBtn}`}
              disabled={busy}
              onClick={() => void executeReset()}
            >
              {busy ? 'Resetting…' : 'Confirm Reset'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className={`status warn ${styles.feedback}`}>
          {error}
        </p>
      )}

      {result && (
        <p role="status" className={`status ok ${styles.feedback} ${styles.tabular}`}>
          Reset complete for period {result.periodStart}: {result.resetCount.toLocaleString('en-IN')} usage{' '}
          {result.resetCount === 1 ? 'record' : 'records'} waived at {formatDateTime(result.resetAt)}
          {result.auditRecorded ? ' (audit log recorded).' : ' (audit log warning).'}
        </p>
      )}
    </section>
  );
}
