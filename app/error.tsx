'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import Brand from './components/Brand';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="shell recovery-page">
      <nav className="nav" aria-label="Error page navigation">
        <Brand />
      </nav>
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
          Page unavailable
        </div>
        <h1>Something went wrong loading this page.</h1>
        <p className="muted">
          Your account and saved statements are unaffected. Try again or contact support if this persists.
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
            href="/support"
          >
            Contact support
          </Link>
          <Link
            className="btn quiet"
            style={{ borderRadius: 12, minHeight: 44 }}
            href="/"
          >
            Back to home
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
