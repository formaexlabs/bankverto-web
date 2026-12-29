"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { User, Briefcase } from "lucide-react";
import { SPRING_MICRO } from "@/lib/motion";
import CapsuleButton from "./CapsuleButton";

const WORKSPACES = [
  {
    id: "personal" as const,
    title: "Personal Finance",
    summary:
      "Upload statements in any format, read plain-English narrations, and stop tracking unwanted subscriptions with bank cancellation steps.",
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
        gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
        gap: 16,
        alignItems: "stretch",
        fontFamily: "var(--font-ui)",
      }}
    >
      {/* Left selector column — frosted surface cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {WORKSPACES.map((item) => {
          const isSelected = item.id === active;
          const Icon = item.id === "personal" ? User : Briefcase;
          const accentBorder = item.id === "personal" ? "var(--color-orange)" : "var(--color-violet)";
          const accentText = item.id === "personal" ? "var(--color-orange-text)" : "var(--color-violet-text)";
          const accentBg =
            item.id === "personal" ? "rgba(252, 80, 0, 0.12)" : "var(--surface-accent-tint)";
          return (
            <motion.button
              key={item.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setActive(item.id)}
              whileTap={{ scale: 0.97 }}
              transition={SPRING_MICRO}
              style={{
                flex: 1,
                textAlign: "left",
                padding: 24,
                borderRadius: "var(--radius-compact)",
                background: isSelected ? "var(--material-thick)" : "var(--surface-subtle)",
                WebkitBackdropFilter: isSelected ? "var(--blur-regular)" : "none",
                backdropFilter: isSelected ? "var(--blur-regular)" : "none",
                border: isSelected ? `1.5px solid ${accentBorder}` : "var(--border-hairline)",
                boxShadow: isSelected ? "var(--edge-highlight), var(--shadow-float)" : "none",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 10,
                color: "var(--color-ink)",
                fontFamily: "var(--font-ui)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span className={`caldera-icon-badge ${item.id === "personal" ? "orange" : "violet"}`}>
                    <Icon size={20} strokeWidth={1.85} aria-hidden="true" />
                  </span>
                  <span
                    className="display-font"
                    style={{ fontSize: 26, lineHeight: 1, letterSpacing: "-0.02em" }}
                  >
                    {item.title}
                  </span>
                </div>
                {isSelected && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "4px 10px",
                      borderRadius: "var(--radius-chip)",
                      background: accentBg,
                      color: accentText,
                    }}
                  >
                    Active
                  </span>
                )}
              </div>
              <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)", lineHeight: 1.55 }}>
                {item.summary}
              </p>
            </motion.button>
          );
        })}
      </div>

      {/* Right color-matched live UI preview */}
      <div
        className={active === "personal" ? "caldera-panel-orange" : "caldera-panel-violet"}
        style={{
          padding: 28,
          borderRadius: "var(--radius-compact)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 20,
          overflow: "hidden",
          boxShadow: "var(--shadow-low)",
          transition: "background-color var(--duration-base) var(--ease-entrance)",
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={SPRING_MICRO}
          >
            <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.92, marginBottom: 12 }}>
              {current.previewTitle}
            </div>
            <div
              style={{
                background: "var(--color-surface-1)",
                color: "var(--color-ink)",
                border: "var(--border-hairline)",
                borderRadius: 16,
                padding: "4px 18px",
              }}
            >
              {current.rows.map((row, idx) => (
                <div
                  key={row.label}
                  style={{
                    borderTop: idx === 0 ? "none" : "var(--border-hairline)",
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
