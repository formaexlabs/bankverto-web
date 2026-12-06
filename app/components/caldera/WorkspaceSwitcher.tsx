"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { User, Briefcase } from "lucide-react";
import { MECHANICAL_EASE, TACTILE_SPRING } from "@/lib/motion";
import CapsuleButton from "./CapsuleButton";

const WORKSPACES = [
  {
    id: "personal" as const,
    title: "Personal Finance",
    summary:
      "Upload statements in any format, read full-context plain-English narrations, and revoke unwanted recurring subscriptions in 1 click.",
    href: "/personal",
    cta: "Explore Personal Finance",
    previewTitle: "Personal Ledger & Subscriptions",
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
      "Track 12 month Apr to Mar FY statement continuity per client bank account, inspect PDF snippet proof, and export TallyPrime XLSX or XML.",
    href: "/ca",
    cta: "Explore CA Workspace",
    previewTitle: "Client FY 2025-26 Coverage & Tally Ledger",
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
        gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
        gap: 16,
        alignItems: "stretch",
      }}
    >
      {/* Left selector column */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {WORKSPACES.map((item) => {
          const isSelected = item.id === active;
          const Icon = item.id === "personal" ? User : Briefcase;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActive(item.id)}
              style={{
                position: "relative",
                textAlign: "left",
                padding: 24,
                borderRadius: 24,
                background: "transparent",
                border: isSelected ? "1px solid transparent" : "var(--border-hairline)",
                cursor: "pointer",
                overflow: "hidden",
              }}
            >
              {isSelected && (
                <motion.div
                  layoutId="workspace-selector-bg"
                  transition={TACTILE_SPRING}
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "var(--color-panel)",
                    borderRadius: 24,
                    border: "var(--border-hairline)",
                    boxShadow: "var(--shadow-low)",
                    zIndex: 0,
                  }}
                />
              )}
              <div style={{ position: "relative", zIndex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: isSelected ? 10 : 0 }}>
                  <span className={`caldera-icon-badge ${item.id === "personal" ? "orange" : "violet"}`}>
                    <Icon size={20} strokeWidth={1.85} aria-hidden="true" />
                  </span>
                  <span className="display-font" style={{ fontSize: 28, lineHeight: 1 }}>
                    {item.title}
                  </span>
                </div>
                {isSelected && (
                  <p style={{ margin: 0, fontSize: 15, color: "var(--color-muted)" }}>{item.summary}</p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Right Electric Violet story & live UI preview */}
      <div
        className="caldera-panel-violet"
        style={{
          padding: 28,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 24,
          overflow: "hidden",
          boxShadow: "var(--shadow-low)",
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.25, ease: MECHANICAL_EASE }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", opacity: 0.85, marginBottom: 12 }}>
              {current.previewTitle}
            </div>
            <div style={{ background: "var(--color-panel)", color: "var(--color-ink)", borderRadius: 20, padding: "6px 18px" }}>
              {current.rows.map((row, idx) => (
                <motion.div
                  key={row.label}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.05, ease: MECHANICAL_EASE }}
                  style={{
                    borderTop: idx === 0 ? "none" : "1px solid rgba(7,6,7,0.09)",
                    padding: "14px 0",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{row.label}</div>
                    <div style={{ fontSize: 12, color: "var(--color-muted)" }}>{row.tag}</div>
                  </div>
                  <div className="tabular-nums" style={{ fontWeight: 700, fontSize: 15 }}>
                    {row.amount}
                  </div>
                </motion.div>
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
