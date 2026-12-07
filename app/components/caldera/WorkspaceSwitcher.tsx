"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { User, Briefcase } from "lucide-react";
import { MECHANICAL_EASE } from "@/lib/motion";
import CapsuleButton from "./CapsuleButton";

const WORKSPACES = [
  {
    id: "personal" as const,
    title: "Personal Finance",
    summary:
      "Upload statements in any format, read plain-English narrations, and revoke unwanted recurring subscriptions in 1 click.",
    href: "/personal",
    cta: "Explore Personal Finance",
    previewTitle: "Personal ledger and subscriptions",
    rows: [
      { label: "UPI Payment to Swiggy for Food Delivery", amount: "-₹486.00", tag: "Food & Dining" },
      { label: "NACH Auto Debit to HDFC Bank Home Loan EMI", amount: "-₹34,200.00", tag: "Loans & EMIs" },
      { label: "Netflix India Monthly Streaming Mandate", amount: "-₹649.00", tag: "Active Subscription" },
    ],
  },
  {
    id: "ca" as const,
    title: "CA Workspace",
    summary:
      "Track 12-month Apr to Mar FY statement continuity per client bank account, inspect PDF snippet proof, and export TallyPrime XLSX or XML.",
    href: "/ca",
    cta: "Explore CA Workspace",
    previewTitle: "Client FY 2025-26 coverage and Tally ledger",
    rows: [
      { label: "Apr to Mar Continuity: 11/12 Months Verified (1 Break Flagged)", amount: "HDFC 4821", tag: "FY Strip" },
      { label: "NEFT Settlement to Sharma Logistics Inv #409", amount: "-₹1,28,500.00", tag: "Sundry Creditors" },
      { label: "RTGS Receipt from Apex Retail GST Invoice #118", amount: "+₹3,42,200.00", tag: "Sales Receipt" },
    ],
  },
];

export default function WorkspaceSwitcher() {
  const [active, setActive] = useState<"personal" | "ca">("personal");
  const current = WORKSPACES.find((w) => w.id === active)!;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
        gap: 16,
        alignItems: "stretch",
      }}
    >
      {/* Left selector column — equal height cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {WORKSPACES.map((item) => {
          const isSelected = item.id === active;
          const Icon = item.id === "personal" ? User : Briefcase;
          const accentColor = item.id === "personal" ? "var(--color-orange)" : "var(--color-violet)";
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setActive(item.id)}
              style={{
                flex: 1,
                textAlign: "left",
                padding: 24,
                borderRadius: 20,
                background: isSelected ? "var(--color-panel)" : "rgba(255, 255, 255, 0.45)",
                border: isSelected ? `1.5px solid ${accentColor}` : "var(--border-hairline)",
                boxShadow: isSelected ? "var(--shadow-low)" : "none",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 10,
                transition: "background-color 160ms ease, border-color 160ms ease",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span className={`caldera-icon-badge ${item.id === "personal" ? "orange" : "violet"}`}>
                    <Icon size={20} strokeWidth={1.85} aria-hidden="true" />
                  </span>
                  <span className="display-font" style={{ fontSize: 26, lineHeight: 1 }}>
                    {item.title}
                  </span>
                </div>
                {isSelected && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "4px 10px",
                      borderRadius: 9999,
                      background: item.id === "personal" ? "rgba(252, 80, 0, 0.12)" : "rgba(82, 74, 233, 0.12)",
                      color: accentColor,
                    }}
                  >
                    Active
                  </span>
                )}
              </div>
              <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)", lineHeight: 1.55 }}>
                {item.summary}
              </p>
            </button>
          );
        })}
      </div>

      {/* Right color-matched live UI preview */}
      <div
        className={active === "personal" ? "caldera-panel-orange" : "caldera-panel-violet"}
        style={{
          padding: 28,
          borderRadius: 20,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 20,
          overflow: "hidden",
          transition: "background-color 200ms ease",
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: MECHANICAL_EASE }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.9, marginBottom: 12 }}>
              {current.previewTitle}
            </div>
            <div style={{ background: "var(--color-panel)", color: "var(--color-ink)", borderRadius: 16, padding: "4px 18px" }}>
              {current.rows.map((row, idx) => (
                <div
                  key={row.label}
                  style={{
                    borderTop: idx === 0 ? "none" : "1px solid rgba(7,6,7,0.09)",
                    padding: "13px 0",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{row.label}</div>
                    <div style={{ fontSize: 12, color: "var(--color-muted)" }}>{row.tag}</div>
                  </div>
                  <div className="tabular-nums" style={{ fontWeight: 700, fontSize: 14 }}>
                    {row.amount}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>

        <div>
          <CapsuleButton href={current.href} variant="paper">
            {current.cta}
          </CapsuleButton>
        </div>
      </div>
    </div>
  );
}
