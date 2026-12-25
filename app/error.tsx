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
      <section className="recovery-panel ws-error-panel">
        <div className="recovery-code ws-error-code">
          Page unavailable
        </div>
        <h1>Something went wrong loading this page.</h1>
        <p className="muted">
          Your account and saved statements are unaffected. Try again or contact support if this persists.
        </p>
        <div className="recovery-actions ws-error-actions">
          <button
            type="button"
            className="btn primary"
            onClick={reset}
          >
            Try again
          </button>
          <Link className="btn" href="/support">
            Contact support
          </Link>
          <Link className="btn quiet" href="/">
            Back to home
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
