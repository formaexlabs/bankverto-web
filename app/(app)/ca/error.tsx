'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function CAErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('ca_workspace_error_boundary', error);
  }, [error]);

  return (
    <main className="shell recovery-page">
      <section className="recovery-panel ws-error-panel">
        <div className="recovery-code ws-error-code">
          CA Practice workspace unavailable
        </div>
        <h1>We could not load this practice view.</h1>
        <p className="muted">
          Your client records and uploaded statements remain safe. Try again or contact support if this continues.
        </p>
        <div className="recovery-actions ws-error-actions">
          <button
            type="button"
            className="btn primary"
            onClick={reset}
          >
            Try again
          </button>
          <Link
            className="btn"
            href="/ca/clients"
          >
            Client directory
          </Link>
          <Link
            className="btn quiet"
            href="/ca/settings?tab=support"
          >
            Contact support
          </Link>
        </div>
        <details className="ws-error-details">
          <summary>Technical details</summary>
          <div className="ws-error-details-box">
            <div>Digest: {error.digest || 'none'}</div>
            <div>Message: {error.message || 'Unknown error'}</div>
          </div>
        </details>
      </section>
    </main>
  );
}
