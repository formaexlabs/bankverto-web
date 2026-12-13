'use client';

import { useEffect } from "react";
import Link from "next/link";

export default function CAErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("ca_workspace_error_boundary", error);
  }, [error]);

  return (
    <main className="shell recovery-page">
      <section className="recovery-panel">
        <div className="recovery-code">CA Practice workspace unavailable</div>
        <h1>We could not load this practice view.</h1>
        <p className="muted">
          Your client records and uploaded statements remain safe. Reload this page or return to your client directory.
        </p>
        <div className="recovery-actions">
          <button type="button" className="btn primary" onClick={reset}>
            Reload view
          </button>
          <Link className="btn" href="/ca/clients">
            Client directory
          </Link>
          <Link className="btn quiet" href="/ca/support">
            Contact support
          </Link>
        </div>
      </section>
    </main>
  );
}
