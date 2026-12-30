'use client';

import {type FormEvent, useState} from 'react';
import {useRouter} from 'next/navigation';
import {formatDateTime} from '@/lib/display-date';
import styles from './AdminWorkspace.module.css';

type GrantedSubscription = {
  id: string;
  userId: string;
  workspaceId: string;
  planFamily?: string;
  planCode: string;
  planName: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  uploadLimit: number | null;
  pageLimit: number | null;
};

type GrantedPages = {
  id: string;
  userId: string;
  workspaceId: string;
  workspaceType: 'personal' | 'ca';
  pages: number;
  remainingPages: number;
  validityMonths: number;
  expiresAt: string;
  reason: string | null;
};

type GrantPlanResponse = {
  kind: 'plan';
  subscription: GrantedSubscription;
  usageRowsReset: number;
  auditRecorded: boolean;
};

type GrantPagesResponse = {
  kind: 'pages';
  grant: GrantedPages;
  auditRecorded: boolean;
};

const PLAN_OPTIONS = [
  {value: 'personal_pro', label: 'Personal Pro (Monthly · 25 uploads / 150 pages)'},
  {value: 'personal_plus', label: 'Personal Plus (Monthly · 10 uploads / 60 pages)'},
  {value: 'personal_pro_annual', label: 'Personal Pro Annual (25 uploads / 150 pages per mo)'},
  {value: 'personal_plus_annual', label: 'Personal Plus Annual (10 uploads / 60 pages per mo)'},
  {value: 'ca_solo', label: 'CA Solo (Monthly · 30 uploads / 300 pages / 15 clients)'},
  {value: 'ca_practice', label: 'CA Practice (Monthly · 100 uploads / 1,000 pages / 50 clients)'},
  {value: 'ca_firm', label: 'CA Firm (Monthly · 300 uploads / 3,000 pages / 200 clients)'},
  {value: 'ca_solo_annual', label: 'CA Solo Annual (30 uploads / 300 pages per mo / 15 clients)'},
  {value: 'ca_practice_annual', label: 'CA Practice Annual (100 uploads / 1,000 pages per mo / 50 clients)'},
  {value: 'ca_firm_annual', label: 'CA Firm Annual (300 uploads / 3,000 pages per mo / 200 clients)'},
];

export default function AdminGrantPlan() {
  const router = useRouter();
  const [mode, setMode] = useState<'grant_plan' | 'grant_payg_pages'>('grant_plan');
  const [userIdentifier, setUserIdentifier] = useState('');
  const [workspaceId, setWorkspaceId] = useState('');
  const [planCode, setPlanCode] = useState('personal_pro');
  const [durationMonths, setDurationMonths] = useState('1');
  const [workspaceType, setWorkspaceType] = useState<'personal' | 'ca'>('personal');
  const [pages, setPages] = useState('100');
  const [validityMonths, setValidityMonths] = useState('12');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<GrantPlanResponse | GrantPagesResponse | null>(null);

  const isCaPlan = planCode.startsWith('ca_');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const trimmed = userIdentifier.trim();
    if (!trimmed) {
      setError('Enter a target user UUID or email address.');
      return;
    }

    setError('');
    setResult(null);

    if (mode === 'grant_plan') {
      const months = Number.parseInt(durationMonths, 10);
      if (!Number.isInteger(months) || months < 1 || months > 24) {
        setError('Duration must be between 1 and 24 months.');
        return;
      }

      setBusy(true);
      try {
        const response = await fetch('/api/admin/grant-plan', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          cache: 'no-store',
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            action: 'grant_plan',
            userIdentifier: trimmed,
            planCode,
            durationMonths: months,
            ...(isCaPlan && workspaceId.trim() ? {workspaceId: workspaceId.trim()} : {}),
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(typeof payload.error === 'string' ? payload.error : 'Could not grant plan.');
        }
        setResult({
          kind: 'plan',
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
      return;
    }

    const parsedPages = Number.parseInt(pages, 10);
    if (!Number.isInteger(parsedPages) || parsedPages < 1 || parsedPages > 25000) {
      setError('Pages must be between 1 and 25,000.');
      return;
    }
    const parsedValidity = Number.parseInt(validityMonths, 10);
    if (!Number.isInteger(parsedValidity) || parsedValidity < 1 || parsedValidity > 36) {
      setError('Validity must be between 1 and 36 months.');
      return;
    }
    if (reason.trim().length > 200) {
      setError('Reason must be 200 characters or fewer.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch('/api/admin/grant-plan', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          action: 'grant_payg_pages',
          userIdentifier: trimmed,
          workspaceType,
          ...(workspaceId.trim() ? {workspaceId: workspaceId.trim()} : {}),
          pages: parsedPages,
          validityMonths: parsedValidity,
          ...(reason.trim() ? {reason: reason.trim()} : {}),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof payload.error === 'string' ? payload.error : 'Could not grant extra pages.');
      }
      setResult({
        kind: 'pages',
        grant: payload.grant as GrantedPages,
        auditRecorded: Boolean(payload.auditRecorded),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not grant extra pages.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="workspace-card" aria-labelledby="admin-grant-plan-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeadingGroup}>
          <p className="eyebrow">Complimentary access</p>
          <h2 id="admin-grant-plan-heading">
            {mode === 'grant_plan' ? 'Grant Plan' : 'Grant Extra Pages'}
          </h2>
          <p className={styles.sectionCopy}>
            {mode === 'grant_plan'
              ? 'Activates a non-renewing Personal or CA plan without Razorpay billing and clears current-month usage counters for that workspace.'
              : 'Adds complimentary PAYG page credits directly to a Personal or CA workspace ledger (used after monthly quota, FIFO by earliest expiry).'}
          </p>
        </div>
      </div>

      <div role="group" aria-label="Grant mode" style={{display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap'}}>
        <button
          type="button"
          className={`capsule-btn capsule-sm ${mode === 'grant_plan' ? 'capsule-primary' : 'capsule-secondary'}`}
          aria-pressed={mode === 'grant_plan'}
          disabled={busy}
          onClick={() => {
            setMode('grant_plan');
            setError('');
            setResult(null);
          }}
        >
          Grant Plan
        </button>
        <button
          type="button"
          className={`capsule-btn capsule-sm ${mode === 'grant_payg_pages' ? 'capsule-primary' : 'capsule-secondary'}`}
          aria-pressed={mode === 'grant_payg_pages'}
          disabled={busy}
          onClick={() => {
            setMode('grant_payg_pages');
            setError('');
            setResult(null);
          }}
        >
          Grant Extra Pages
        </button>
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

        {mode === 'grant_plan' ? (
          <>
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

            {isCaPlan && (
              <label className={styles.grantField}>
                <span>CA Workspace ID (optional if user manages only one)</span>
                <input
                  type="text"
                  className={`workspace-input ${styles.grantInput}`}
                  placeholder="Optional CA workspace UUID"
                  value={workspaceId}
                  onChange={(e) => setWorkspaceId(e.target.value)}
                  disabled={busy}
                  autoComplete="off"
                />
              </label>
            )}
          </>
        ) : (
          <>
            <div className={styles.grantRow}>
              <label className={styles.grantField}>
                <span>Workspace type</span>
                <select
                  className={`workspace-input ${styles.grantInput}`}
                  value={workspaceType}
                  onChange={(e) => setWorkspaceType(e.target.value === 'ca' ? 'ca' : 'personal')}
                  disabled={busy}
                >
                  <option value="personal">Personal</option>
                  <option value="ca">CA Workspace</option>
                </select>
              </label>

              <label className={styles.grantField}>
                <span>Workspace ID (optional)</span>
                <input
                  type="text"
                  className={`workspace-input ${styles.grantInput}`}
                  placeholder="Optional workspace UUID"
                  value={workspaceId}
                  onChange={(e) => setWorkspaceId(e.target.value)}
                  disabled={busy}
                  autoComplete="off"
                />
              </label>
            </div>

            <div className={styles.grantRow}>
              <label className={styles.grantField}>
                <span>Pages (1–25,000)</span>
                <input
                  type="number"
                  min={1}
                  max={25000}
                  step={1}
                  className={`workspace-input ${styles.grantInput} ${styles.tabular}`}
                  value={pages}
                  onChange={(e) => setPages(e.target.value)}
                  disabled={busy}
                />
              </label>

              <label className={styles.grantField}>
                <span>Validity (months, 1–36)</span>
                <input
                  type="number"
                  min={1}
                  max={36}
                  step={1}
                  className={`workspace-input ${styles.grantInput} ${styles.tabular}`}
                  value={validityMonths}
                  onChange={(e) => setValidityMonths(e.target.value)}
                  disabled={busy}
                />
              </label>
            </div>

            <label className={styles.grantField}>
              <span>Reason (optional, max 200 chars)</span>
              <input
                type="text"
                maxLength={200}
                className={`workspace-input ${styles.grantInput}`}
                placeholder="e.g. Support compensation"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={busy}
              />
            </label>
          </>
        )}

        <div className={styles.grantActions}>
          <button type="submit" className="btn primary capsule" disabled={busy}>
            {busy
              ? mode === 'grant_plan'
                ? 'Granting Plan…'
                : 'Granting Pages…'
              : mode === 'grant_plan'
                ? 'Grant Plan'
                : 'Grant Extra Pages'}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className={`status warn ${styles.feedback}`}>
          {error}
        </p>
      )}

      {result && result.kind === 'plan' && (
        <div role="status" className={`workspace-well ${styles.grantSummary}`}>
          <div className={styles.grantSummaryTop}>
            <span className="workspace-pill green">Active · {result.subscription.planName}</span>
            <span className={styles.ticketReference}>Sub {result.subscription.id}</span>
          </div>
          <p className={`${styles.grantSummaryLine} ${styles.tabular}`}>
            User {result.subscription.userId} · Workspace {result.subscription.workspaceId}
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

      {result && result.kind === 'pages' && (
        <div role="status" className={`workspace-well ${styles.grantSummary}`}>
          <div className={styles.grantSummaryTop}>
            <span className="workspace-pill green">
              +{result.grant.pages.toLocaleString('en-IN')} pages · {result.grant.workspaceType === 'ca' ? 'CA' : 'Personal'}
            </span>
            <span className={styles.ticketReference}>Lot {result.grant.id}</span>
          </div>
          <p className={`${styles.grantSummaryLine} ${styles.tabular}`}>
            User {result.grant.userId} · Workspace {result.grant.workspaceId}
          </p>
          <p className={`${styles.grantSummaryLine} ${styles.tabular}`}>
            Expires {formatDateTime(result.grant.expiresAt)} ({result.grant.validityMonths} mo)
            {result.grant.reason ? ` · ${result.grant.reason}` : ''}
            {result.auditRecorded ? ' · Audit log recorded' : ' · Audit log warning'}
          </p>
        </div>
      )}
    </section>
  );
}
