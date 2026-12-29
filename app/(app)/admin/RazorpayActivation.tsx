'use client';

import {useCallback, useEffect, useState} from 'react';
import styles from './AdminWorkspace.module.css';

type Status = {
  legalDisclosures: {ready: boolean; missing: string[]};
  productionArrangements: {ready: boolean; missing: string[]};
  checkoutConfiguration: {ready: boolean; missing: string[]};
  apiConfigured: boolean;
  mode: 'live' | 'test' | 'invalid' | 'missing';
  webhookConfigured: boolean;
  serverDatabaseConfigured: boolean;
  providerReachable: boolean;
  financialProcessingConfigured: boolean;
  readyForSync: boolean;
  activated: boolean;
  plans: {total: number; configured: number; active: number};
  payg: {total: number; active: number};
  webhook: {endpoint: string; events: string[]};
};

export default function RazorpayActivation() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refreshData = useCallback(() => {
    return fetch('/api/billing/admin-status', {cache: 'no-store', signal: AbortSignal.timeout(30000)})
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error || 'Could not load Razorpay readiness.');
        setError('');
        setStatus(d);
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Could not load Razorpay readiness.');
      });
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  async function sync() {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await fetch('/api/billing/sync-plans', {method: 'POST', signal: AbortSignal.timeout(60000)});
      const d = await r.json();
      if (!r.ok) {
        const detail = [d.planCode, d.reason].filter(Boolean).join(': ');
        const base = d.error || 'Razorpay plan synchronization failed.';
        throw Error(detail ? `${base} (${detail})` : base);
      }
      setMessage(`Razorpay synchronized. ${d.total || 10} paid plans verified and Bankverto billing activated.`);
      await refreshData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Razorpay plan synchronization failed.');
    } finally {
      setBusy(false);
    }
  }

  const pill = (ok: boolean, label: string) => (
    <span className={`workspace-pill ${ok ? 'green' : 'grey'}`}>
      {label}: {ok ? 'Ready' : 'Pending'}
    </span>
  );

  return (
    <section className="workspace-card" aria-labelledby="razorpay-activation-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeadingGroup}>
          <p className="eyebrow">Payment gateway</p>
          <h2 id="razorpay-activation-heading">Razorpay production activation</h2>
          <p className={styles.sectionCopy}>
            Secrets remain server-side. This panel exposes readiness only and can synchronize the provider catalog
            after credentials and webhook signing are configured.
          </p>
        </div>
        <button
          type="button"
          className="btn primary capsule"
          onClick={sync}
          disabled={busy || !status?.readyForSync || status?.activated}
        >
          {busy ? 'Synchronizing…' : status?.activated ? 'Activated' : 'Synchronize & activate'}
        </button>
      </div>

      {status && (
        <>
          <div className={styles.pillRow}>
            {pill(status.apiConfigured, 'API credentials')}
            {pill(status.mode === 'live', 'Live environment')}
            {pill(status.webhookConfigured, 'Webhook secret')}
            {pill(status.serverDatabaseConfigured, 'Billing bridge')}
            {pill(status.providerReachable, 'Provider connection')}
            {pill(status.financialProcessingConfigured, 'Statement processing')}
            {pill(status.checkoutConfiguration.ready, 'Checkout config')}
          </div>

          {status.mode === 'test' && (
            <p className={`status warn ${styles.feedback}`}>
              Test-mode Razorpay keys cannot activate production plans. Use a separate staging catalog and test webhook
              target, not the live Supabase project.
            </p>
          )}

          {!status.checkoutConfiguration.ready && (
            <p className={styles.sectionCopy}>
              Checkout configuration: {status.checkoutConfiguration.missing.join(', ')}.
            </p>
          )}

          {!status.productionArrangements.ready && (
            <details style={{marginTop: 'var(--space-3)'}}>
              <summary className={styles.sectionCopy} style={{cursor: 'pointer'}}>
                Operator records
              </summary>
              <p className={styles.sectionCopy}>
                Unconfirmed records: {status.productionArrangements.missing.join(', ')}. These records are separate from
                technical checkout availability; this panel does not certify them.
              </p>
            </details>
          )}

          <div className={styles.metricStrip3}>
            <div className={`workspace-subcard ${styles.metricBox}`}>
              <span className={styles.kpiLabel}>Plan IDs</span>
              <span className={styles.metricBoxValue}>
                {status.plans.configured}/{status.plans.total}
              </span>
            </div>
            <div className={`workspace-subcard ${styles.metricBox}`}>
              <span className={styles.kpiLabel}>Paid plans active</span>
              <span className={styles.metricBoxValue}>
                {status.plans.active}/{status.plans.total}
              </span>
            </div>
            <div className={`workspace-subcard ${styles.metricBox}`}>
              <span className={styles.kpiLabel}>PAYG packs active</span>
              <span className={styles.metricBoxValue}>
                {status.payg.active}/{status.payg.total}
              </span>
            </div>
          </div>

          <div className={`workspace-well ${styles.webhookWell}`}>
            <span className={styles.kpiLabel}>Webhook endpoint</span>
            <code className={styles.webhookCode}>{status.webhook.endpoint}</code>
            <p className={styles.sectionCopy} style={{marginTop: 0}}>
              Subscribe this endpoint to: {status.webhook.events.join(', ')}.
            </p>
          </div>
        </>
      )}

      {message && (
        <p role="status" className={`status ok ${styles.feedback}`}>
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className={`status warn ${styles.feedback}`}>
          {error}
        </p>
      )}
    </section>
  );
}
