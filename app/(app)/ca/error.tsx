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
          CA Practice workspace unavailable
        </div>
        <h1>We could not load this practice view.</h1>
        <p className="muted">
          Your client records and uploaded statements remain safe. Try again or contact support if this continues.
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
            href="/ca/clients"
          >
            Client directory
          </Link>
          <Link
            className="btn quiet"
            style={{ borderRadius: 12, minHeight: 44 }}
            href="/ca/support"
          >
            Contact support
          </Link>
        </div>
        <details style={{ marginTop: 18, fontSize: 13, color: 'var(--color-muted, #61594f)' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Technical details</summary>
          <div style={{ marginTop: 8, padding: 12, borderRadius: 8, background: 'rgba(40, 35, 31, 0.04)', fontFamily: 'monospace', fontSize: 12, overflowWrap: 'anywhere' }}>
            <div>Digest: {error.digest || 'none'}</div>
            <div>Message: {error.message || 'Unknown error'}</div>
          </div>
        </details>
      </section>
    </main>
  );
}
