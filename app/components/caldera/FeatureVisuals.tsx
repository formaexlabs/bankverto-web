"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertTriangle, Trash2, Lock, FileSpreadsheet, RotateCcw } from "lucide-react";
import { SPRING_DEFAULT, SPRING_MICRO } from "@/lib/motion";

export function BalanceMathVisual() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={SPRING_DEFAULT}
      className="fv-frame fv-frame--orange"
    >
      <div className="fv-card">
        <div className="fv-head">
          <span className="fv-eyebrow">Row Math &amp; Purge Check</span>
          <span className="fv-verified-pill">
            <CheckCircle2 size={13} aria-hidden="true" /> Verified
          </span>
        </div>

        <div className="fv-metrics-grid">
          {[
            { label: "Opening", val: "₹1,42,810" },
            { label: "Net Flow", val: "+₹21,550" },
            { label: "Closing", val: "₹1,64,360" },
          ].map((item) => (
            <div key={item.label} className="fv-metric-tile">
              <div className="fv-metric-label">{item.label}</div>
              <div className="tabular-nums fv-metric-value">{item.val}</div>
            </div>
          ))}
        </div>

        <div className="fv-purge-row">
          <span className="fv-purge-label">
            <Trash2 size={15} className="fv-purge-icon" aria-hidden="true" />
            <span>Raw PDF purged after commit</span>
          </span>
          <strong className="tabular-nums fv-purge-bytes">0 bytes</strong>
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
      transition={SPRING_DEFAULT}
      className="fv-frame fv-frame--violet"
    >
      <div className="fv-card">
        <div className="fv-tabs" role="tablist" aria-label="Export format preview">
          {EXPORT_MODES.map((mode) => {
            const active = mode.id === selected;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelected(mode.id)}
                className={`fv-tab${active ? " is-active" : ""}`}
              >
                {active && (
                  <motion.span
                    layoutId="export-visual-pill"
                    transition={SPRING_MICRO}
                    className="fv-tab-pill"
                  />
                )}
                <span className="fv-tab-label">{mode.label}</span>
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
            transition={SPRING_MICRO}
            className="fv-export-row"
          >
            <div className="fv-export-main">
              <span className="caldera-icon-badge violet">
                <FileSpreadsheet size={18} aria-hidden="true" />
              </span>
              <div>
                <div className="fv-export-title">{current.label}</div>
                <div className="fv-export-sub">{current.sub}</div>
              </div>
            </div>
            <span className="fv-ext-badge">{current.ext}</span>
          </motion.div>
        </AnimatePresence>

        <div className="fv-lock-note">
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
      transition={SPRING_DEFAULT}
      className="fv-frame fv-frame--orange"
    >
      <div className="fv-card fv-card--tight">
        <div className="fv-eyebrow">Interactive Mandate Preview</div>
        <div className="fv-mandate-box">
          <div>
            <div className={`fv-mandate-title${revoked ? " is-revoked" : ""}`}>
              Cloud Storage Pro
            </div>
            <div className="fv-mandate-sub">UPI AutoPay · ₹649 / month</div>
          </div>
          <motion.button
            type="button"
            onClick={() => setRevoked((v) => !v)}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_MICRO}
            className={`fv-revoke-btn${revoked ? " is-revoked" : ""}`}
          >
            {revoked ? <><RotateCcw size={12} aria-hidden="true" /> Restore</> : "Stop tracking"}
          </motion.button>
        </div>
        <div className={`fv-revoke-status${revoked ? " is-revoked" : ""}`}>
          {revoked
            ? "Hidden from recurring spend. Bank cancellation steps available."
            : "Select Stop tracking to hide this item from recurring spend."}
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
      transition={SPRING_DEFAULT}
      className="fv-frame fv-frame--violet"
    >
      <div className="fv-card">
        <div className="fv-head">
          <span className="fv-eyebrow">FY 2025-26 Continuity Strip</span>
          <span className="fv-fy-count tabular-nums">11 / 12 Months</span>
        </div>

        <div className="fv-fy-grid">
          {FY_MONTHS.map((item) => (
            <div
              key={item.m}
              className={`fv-fy-month ${item.ok ? "is-ok" : "is-missing"}`}
            >
              {item.m}
            </div>
          ))}
        </div>

        <div className="fv-fy-alert">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>Nov missing · 1-click WhatsApp reminder ready</span>
        </div>
      </div>
    </motion.div>
  );
}
