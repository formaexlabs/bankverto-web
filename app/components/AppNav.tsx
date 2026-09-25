import Link from "next/link";

export default function AppNav({admin=false}:{admin?:boolean}) {
  return (
    <header className="app-nav">
      <Link className="app-brand" href="/" aria-label="Bankverto home">
        Bank<span>verto</span>
      </Link>
      <nav className="app-nav-main" aria-label="Primary">
        <Link href="/dashboard">Overview</Link>
        <Link href="/transactions">Transactions</Link>
        <Link href="/analytics">Analytics</Link>
        <Link href="/assistant">Money Assistant</Link>
        <details className="app-nav-group">
          <summary>CA Workspace</summary>
          <div className="app-nav-menu">
            <Link href="/ca">Workspace</Link>
            <Link href="/ca/clients">Clients</Link>
            <Link href="/ca/documents">Documents</Link>
            <Link href="/ca/review">Review queue</Link>
            <Link href="/ca/requests">Requests</Link>
            <Link href="/ca/team">Team</Link>
            <Link href="/ca/rules">Rules</Link>
            <Link href="/ca/reconciliation">Reconciliation</Link>
            <Link href="/ca/ledger">Ledger mapping</Link>
            <Link href="/ca/portal">Client portal</Link>
            <Link href="/ca/billing">CA billing</Link>
          </div>
        </details>
      </nav>
      <div className="app-nav-actions">
        <Link className="app-nav-link" href="/pricing">Pricing</Link>
        <Link className="app-nav-link" href="/settings">Settings</Link>
        {admin && <Link className="app-nav-link" href="/admin">Admin</Link>}
        <Link className="btn primary app-upload" href="/upload">Upload statement <span aria-hidden="true">↗</span></Link>
      </div>
    </header>
  );
}
