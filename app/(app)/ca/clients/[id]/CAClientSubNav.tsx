"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function CAClientSubNav({
  clientId,
  clientName,
  fyStart,
  caRole,
  counters,
}: {
  clientId: string;
  clientName: string;
  fyStart: number;
  caRole: "partner" | "staff";
  counters: {
    suspenseCount: number;
    pendingReviewCount: number;
    bankAccountCount: number;
    unmappedDocCount: number;
  };
}) {
  const pathname = usePathname();
  const base = `/ca/clients/${clientId}`;
  const tabs = [
    { href: base, label: "Overview & Bank Accounts", badge: counters.bankAccountCount },
    { href: `${base}/tally-setup`, label: "Tally Masters & Rules" },
    { href: `${base}/transactions`, label: "Ledger Workbench", badge: counters.pendingReviewCount },
    { href: `${base}/clarifications`, label: "Suspense & Queries", badge: counters.suspenseCount },
    { href: `${base}/reconciliation`, label: "Bills & Reconciliation" },
    { href: `${base}/exports`, label: "Tally Export & Audit", badge: counters.unmappedDocCount || undefined },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <div style={{ fontSize: 12, color: "var(--color-muted)" }}>
            <Link href="/ca/clients" style={{ color: "inherit", textDecoration: "underline" }}>
              Practice Command Center
            </Link>{" "}
            / {clientName}
          </div>
          <h1 className="caldera-compact-heading" style={{ margin: "4px 0 0" }}>
            {clientName}
          </h1>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="pill-tag tabular-nums">FY {fyStart}–{String((fyStart + 1) % 100).padStart(2, "0")}</span>
          <span className="pill-tag">{caRole === "partner" ? "Partner (Reviewer)" : "Staff (Maker)"}</span>
          <Link href={`/ca/upload?clientId=${encodeURIComponent(clientId)}`} className="capsule-btn capsule-primary capsule-sm">
            Upload Statement
          </Link>
        </div>
      </div>

      <nav aria-label="Client workspace sections" className="ca-subnav-tabs">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`capsule-btn capsule-sm ${active ? "capsule-primary" : "capsule-outline"}`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && tab.badge > 0 && (
                <span className="tabular-nums" style={{ fontSize: 11, fontWeight: 700, opacity: active ? 0.95 : 0.75 }}>({tab.badge})</span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
