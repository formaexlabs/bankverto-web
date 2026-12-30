'use client';

import {type FormEvent, useState} from 'react';
import {useRouter} from 'next/navigation';
import {formatDateTime} from '@/lib/display-date';
import styles from './AdminWorkspace.module.css';

type GrantedSubscription = {
  id: string;
  userId: string;
  email: string | null;
  workspaceId: string;
  planCode: string;
  planName: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  uploadLimit: number | null;
  pageLimit: number | null;
};

type GrantResponse = {
  subscription: GrantedSubscription;
  usageRowsReset: number;
  auditRecorded: boolean;
};

const PLAN_OPTIONS = [
  {value: 'personal_pro', label: 'Personal Pro (Monthly · 25 uploads / 150 pages)'},
  {value: 'personal_plus', label: 'Personal Plus (Monthly · 10 uploads / 60 pages)'},
  {value: 'personal_pro_annual', label: 'Personal Pro Annual (25 uploads / 150 pages per mo)'},
  {value: 'personal_plus_annual', label: 'Personal Plus Annual (10 uploads / 60 pages per mo)'},
];

export default function AdminGrantPlan() {
  const router = useRouter();
  const [userIdentifier, setUserIdentifier] = useState('');
  const [planCode, setPlanCode] = useState('personal_pro');
  const [durationMonths, setDurationMonths] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<GrantResponse | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const trimmed = userIdentifier.trim();
    if (!trimmed) {
      setError('Enter a target user UUID or email address.');
      return;
    }

    const months = Number.parseInt(durationMonths, 10);
    if (!Number.isInteger(months) || months < 1 || months > 24) {
      setError('Duration must be between 1 and 24 months.');
      return;
    }

    setBusy(true);
    setError('');
    setResult(null);

    try {
      const response = await fetch('/api/admin/grant-plan', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          userIdentifier: trimmed,
          planCode,
          durationMonths: months,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof payload.error === 'string' ? payload.error : 'Could not grant plan.');
      }
      setResult({
        subscription: payload.subscription as GrantedSubscription,
        usageRowsReset: typeof payload.usageRowsReset === 'number' ? payload.usageRowsReset : 0,
        auditRecorded: Boolean(payload.auditRecorded),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not grant plan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="workspace-card" aria-labelledby="admin-grant-plan-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeadingGroup}>
          <p className="eyebrow">Complimentary access</p>
          <h2 id="admin-grant-plan-heading">Grant Personal Plan</h2>
          <p className={styles.sectionCopy}>
            Activates a non-renewing Personal plan without Razorpay billing and clears current-month usage counters for
            that Personal workspace.
          </p>
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className={styles.grantForm} noValidate>
        <label className={styles.grantField}>
          <span>User UUID or email</span>
          <input
            type="text"
            className={`workspace-input ${styles.grantInput}`}
            placeholder="5311592b-a37d-4fe0-92ec-e26e21be0152 or user@example.com"
            value={userIdentifier}
            onChange={(e) => setUserIdentifier(e.target.value)}
            disabled={busy}
            autoComplete="off"
          />
        </label>

        <div className={styles.grantRow}>
          <label className={styles.grantField}>
            <span>Plan</span>
            <select
              className={`workspace-input ${styles.grantInput}`}
              value={planCode}
              onChange={(e) => setPlanCode(e.target.value)}
              disabled={busy}
            >
              {PLAN_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.grantField}>
            <span>Duration (months)</span>
            <input
              type="number"
              min={1}
              max={24}
              step={1}
              className={`workspace-input ${styles.grantInput} ${styles.tabular}`}
              value={durationMonths}
              onChange={(e) => setDurationMonths(e.target.value)}
              disabled={busy}
            />
          </label>
        </div>

        <div className={styles.grantActions}>
          <button type="submit" className="btn primary capsule" disabled={busy}>
            {busy ? 'Granting Plan…' : 'Grant Plan'}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className={`status warn ${styles.feedback}`}>
          {error}
        </p>
      )}

      {result && (
        <div role="status" className={`workspace-well ${styles.grantSummary}`}>
          <div className={styles.grantSummaryTop}>
            <span className="workspace-pill green">Active · {result.subscription.planName}</span>
            <span className={styles.ticketReference}>Sub {result.subscription.id}</span>
          </div>
          <p className={`${styles.grantSummaryLine} ${styles.tabular}`}>
            User {result.subscription.email ? `${result.subscription.email} · ` : ''}
            {result.subscription.userId}
          </p>
          <p className={`${styles.grantSummaryLine} ${styles.tabular}`}>
            Period {formatDateTime(result.subscription.currentPeriodStart)} →{' '}
            {formatDateTime(result.subscription.currentPeriodEnd)} · Auto-renew{' '}
            {result.subscription.cancelAtPeriodEnd ? 'Off (expires at period end)' : 'On'}
          </p>
          <p className={`${styles.grantSummaryLine} ${styles.tabular}`}>
            Limits: {result.subscription.uploadLimit ?? '∞'} uploads / {result.subscription.pageLimit ?? '∞'} pages ·{' '}
            {result.usageRowsReset} usage {result.usageRowsReset === 1 ? 'row' : 'rows'} reset
            {result.auditRecorded ? ' · Audit log recorded' : ' · Audit log warning'}
          </p>
        </div>
      )}
    </section>
  );
}
