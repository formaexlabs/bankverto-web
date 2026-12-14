'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function AppErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('app_workspace_error_boundary', error);
  }, [error]);

  return (
    <main className="shell recovery-page">
      <section
        className="recovery-panel"
        style={{
          borderRadius: 16,
          background: '#ffffff',
          border: '1px solid rgba(40, 35, 31, 0.12)',
          padding: 28,
        }}
      >
        <div
          className="recovery-code"
          style={{ borderRadius: 8, display: 'inline-block' }}
        >
          Workspace unavailable
        </div>
        <h1>We could not load this workspace view.</h1>
        <p className="muted">
          Your statements and ledger records remain safe. Try again or reach out to support if the issue continues.
        </p>
        <div className="recovery-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn primary"
            style={{ borderRadius: 12, minHeight: 44 }}
            onClick={reset}
          >
            Try again
          </button>
          <Link
            className="btn"
            style={{ borderRadius: 12, minHeight: 44 }}
            href="/overview"
          >
            Personal overview
          </Link>
          <Link
            className="btn quiet"
            style={{ borderRadius: 12, minHeight: 44 }}
            href="/support"
          >
            Contact support
          </Link>
        </div>
      </section>
    </main>
  );
}
