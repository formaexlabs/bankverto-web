"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AppErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("app_workspace_error_boundary", error);
  }, [error]);

  return (
    <main className="shell recovery-page">
      <section className="recovery-panel">
        <div className="recovery-code">Workspace unavailable</div>
        <h1>We could not load this workspace view.</h1>
        <p className="muted">
          Your statements and ledger records remain safe. Reload this view or return to your overview.
        </p>
        <div className="recovery-actions">
          <button type="button" className="btn primary" onClick={reset}>
            Reload view
          </button>
          <Link className="btn" href="/overview">
            Personal overview
          </Link>
          <Link className="btn quiet" href="/workspaces?choose=1">
            All workspaces
          </Link>
        </div>
      </section>
    </main>
  );
}
