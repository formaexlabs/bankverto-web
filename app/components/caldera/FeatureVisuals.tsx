"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertTriangle, Trash2, Lock, FileSpreadsheet, RotateCcw } from "lucide-react";
import { MECHANICAL_EASE, TACTILE_SPRING } from "@/lib/motion";

export function BalanceMathVisual() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, ease: MECHANICAL_EASE }}
      style={{
        background: "var(--color-orange)",
        borderRadius: "var(--radius-major)",
        padding: 24,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: "100%",
          background: "#ffffff",
          borderRadius: 18,
          padding: 22,
          boxShadow: "var(--shadow-med)",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--color-muted)" }}>
            Row Math &amp; Purge Check
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#15803d", background: "#dcfce7", padding: "4px 10px", borderRadius: 9999 }}>
            <CheckCircle2 size={13} aria-hidden="true" /> Verified
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
          {[
            { label: "Opening", val: "₹1,42,810" },
            { label: "Net Flow", val: "+₹21,550" },
            { label: "Closing", val: "₹1,64,360" },
          ].map((item) => (
            <div key={item.label} style={{ background: "var(--color-panel)", border: "var(--border-hairline)", borderRadius: 12, padding: "10px 12px" }}>
              <div style={{ fontSize: 11, color: "var(--color-muted)", fontWeight: 600 }}>{item.label}</div>
              <div className="tabular-nums" style={{ fontSize: 15, fontWeight: 800, marginTop: 2 }}>{item.val}</div>
            </div>
          ))}
        </div>

        <div style={{ background: "var(--color-ink)", color: "var(--color-paper)", borderRadius: 12, padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 13 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Trash2 size={15} style={{ color: "var(--color-orange)" }} aria-hidden="true" />
            <span>Raw PDF purged after commit</span>
          </span>
          <strong className="tabular-nums" style={{ color: "var(--color-label-lemon)" }}>0 bytes</strong>
        </div>
      </div>
    </motion.div>
  );
}

const EXPORT_MODES = [
  { id: "tally", label: "TallyPrime XML", sub: "Ledgers + Voucher Types mapped", ext: ".xml" },
  { id: "xlsx", label: "Clean Excel", sub: "Multi-tab summary + ledger", ext: ".xlsx" },
  { id: "query", label: "Query Sheet", sub: "Q-flagged client clarifications", ext: ".xlsx" },
];

export function TallyExportVisual() {
  const [selected, setSelected] = useState("tally");
  const current = EXPORT_MODES.find((m) => m.id === selected) ?? EXPORT_MODES[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, ease: MECHANICAL_EASE }}
      style={{
        background: "var(--color-violet)",
        borderRadius: "var(--radius-major)",
        padding: 24,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: "100%",
          background: "#ffffff",
          borderRadius: 18,
          padding: 22,
          boxShadow: "var(--shadow-med)",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {EXPORT_MODES.map((mode) => {
            const active = mode.id === selected;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setSelected(mode.id)}
                style={{
                  position: "relative",
                  border: "var(--border-hairline)",
                  background: "transparent",
                  borderRadius: 9999,
                  padding: "6px 12px",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                  color: active ? "var(--color-paper)" : "var(--color-ink)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId="export-visual-pill"
                    transition={TACTILE_SPRING}
                    style={{ position: "absolute", inset: 0, borderRadius: 9999, background: "var(--color-ink)", zIndex: 0 }}
                  />
                )}
                <span style={{ position: "relative", zIndex: 1 }}>{mode.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: MECHANICAL_EASE }}
            style={{ background: "var(--color-panel)", border: "var(--border-hairline)", borderRadius: 12, padding: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className="caldera-icon-badge violet">
                <FileSpreadsheet size={18} aria-hidden="true" />
              </span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{current.label}</div>
                <div style={{ fontSize: 12, color: "var(--color-muted)" }}>{current.sub}</div>
              </div>
            </div>
            <span style={{ fontSize: 12, fontWeight: 800, padding: "4px 10px", borderRadius: 9999, background: "var(--color-label-lemon)" }}>
              {current.ext}
            </span>
          </motion.div>
        </AnimatePresence>

        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--color-muted)", fontWeight: 600 }}>
          <Lock size={13} aria-hidden="true" />
          <span>Manual edits stay locked against AI overwrites</span>
        </div>
      </div>
    </motion.div>
  );
}

export function SubscriptionRevokeVisual() {
  const [revoked, setRevoked] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, ease: MECHANICAL_EASE }}
      style={{
        background: "var(--color-orange)",
        borderRadius: "var(--radius-major)",
        padding: 24,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: "100%",
          background: "#ffffff",
          borderRadius: 18,
          padding: 22,
          boxShadow: "var(--shadow-med)",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--color-muted)" }}>
          Interactive Mandate Preview
        </div>
        <div style={{ border: "var(--border-hairline)", borderRadius: 12, padding: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, textDecoration: revoked ? "line-through" : "none", opacity: revoked ? 0.6 : 1 }}>
              Cloud Storage Pro
            </div>
            <div style={{ fontSize: 12, color: "var(--color-muted)" }}>UPI AutoPay · ₹649 / month</div>
          </div>
          <motion.button
            type="button"
            onClick={() => setRevoked((v) => !v)}
            whileTap={{ scale: 0.95 }}
            transition={TACTILE_SPRING}
            style={{
              border: "none",
              borderRadius: 9999,
              padding: "7px 14px",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: revoked ? "var(--color-canvas)" : "var(--color-ink)",
              color: revoked ? "var(--color-ink)" : "var(--color-paper)",
            }}
          >
            {revoked ? <><RotateCcw size={12} /> Restore</> : "1-Click Revoke"}
          </motion.button>
        </div>
        <div style={{ fontSize: 12, fontWeight: 600, color: revoked ? "#15803d" : "var(--color-muted)" }}>
          {revoked
            ? "Suppressed from active recurring spend & cancel guide ready."
            : "Click Revoke to test instant suppression."}
        </div>
      </div>
    </motion.div>
  );
}

const FY_MONTHS = [
  { m: "Apr", ok: true },
  { m: "May", ok: true },
  { m: "Jun", ok: true },
  { m: "Jul", ok: true },
  { m: "Aug", ok: true },
  { m: "Sep", ok: true },
  { m: "Oct", ok: true },
  { m: "Nov", ok: false },
  { m: "Dec", ok: true },
  { m: "Jan", ok: true },
  { m: "Feb", ok: true },
  { m: "Mar", ok: true },
];

export function FyContinuityVisual() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, ease: MECHANICAL_EASE }}
      style={{
        background: "var(--color-violet)",
        borderRadius: "var(--radius-major)",
        padding: 24,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: "100%",
          background: "#ffffff",
          borderRadius: 18,
          padding: 22,
          boxShadow: "var(--shadow-med)",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--color-muted)" }}>
            FY 2025-26 Continuity Strip
          </span>
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-violet)" }}>11 / 12 Months</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 6 }}>
          {FY_MONTHS.map((item) => (
            <div
              key={item.m}
              style={{
                borderRadius: 10,
                padding: "8px 4px",
                textAlign: "center",
                fontSize: 12,
                fontWeight: 700,
                background: item.ok ? "#dcfce7" : "#fee2e2",
                color: item.ok ? "#166534" : "#991b1b",
              }}
            >
              {item.m}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "#991b1b", background: "#fef2f2", borderRadius: 10, padding: "10px 12px" }}>
          <AlertTriangle size={14} aria-hidden="true" />
          <span>Nov missing · 1-click WhatsApp reminder ready</span>
        </div>
      </div>
    </motion.div>
  );
}
