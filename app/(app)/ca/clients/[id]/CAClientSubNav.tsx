"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { SPRING_MICRO } from "@/lib/motion";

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
    <div className="ca-subnav-wrap">
      <div className="ca-card-row-tight">
        <div>
          <div className="ca-subnav-breadcrumb">
            <Link href="/ca/clients">
              Practice Command Center
            </Link>{" "}
            / {clientName}
          </div>
          <h1 className="caldera-compact-heading ca-subnav-heading">
            {clientName}
          </h1>
        </div>
        <div className="ca-actions-sm">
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
              aria-current={active ? "page" : undefined}
              className={`capsule-btn capsule-sm ca-subnav-tab ${active ? "is-active" : "capsule-outline"}`}
            >
              {active && (
                <motion.span
                  layoutId="ca-client-subnav-pill"
                  className="ca-subnav-pill"
                  transition={SPRING_MICRO}
                  aria-hidden="true"
                />
              )}
              <span className="ca-subnav-tab-content">
                <span>{tab.label}</span>
                {typeof tab.badge === "number" && tab.badge > 0 && (
                  <span className={`tabular-nums ca-subnav-badge ${active ? "is-active" : ""}`}>({tab.badge})</span>
                )}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
