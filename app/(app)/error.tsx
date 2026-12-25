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
      <section className="recovery-panel ws-error-panel">
        <div className="recovery-code ws-error-code">
          Workspace unavailable
        </div>
        <h1>We could not load this workspace view.</h1>
        <p className="muted">
          Your statements and ledger records remain safe. Try again or reach out to support if the issue continues.
        </p>
        <div className="recovery-actions ws-error-actions">
          <button
            type="button"
            className="btn primary"
            onClick={reset}
          >
            Try again
          </button>
          <Link className="btn" href="/overview">
            Personal overview
          </Link>
          <Link className="btn quiet" href="/support">
            Contact support
          </Link>
        </div>
        <details className="ws-error-details">
          <summary>Technical details</summary>
          <div className="ws-error-details-box">
            <div>Digest: {error.digest || 'none'}</div>
            <div>Message: {error.message || 'Unknown workspace error'}</div>
          </div>
        </details>
      </section>
    </main>
  );
}
