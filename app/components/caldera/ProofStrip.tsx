"use client";
import { motion } from "framer-motion";
import { Layers, CalendarRange, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { MECHANICAL_EASE, TACTILE_SPRING } from "@/lib/motion";

const PROOF_ITEMS = [
  { label: "Multiple Formats Supported", value: "MULTI", Icon: Layers, tone: "orange" as const },
  { label: "FY Apr to Mar Continuity Grid", value: "12-MO", Icon: CalendarRange, tone: "violet" as const },
  { label: "TallyPrime Ready Exports", value: "1-CLICK", Icon: FileSpreadsheet, tone: "ink" as const },
  { label: "Raw Source Files Retained", value: "0", Icon: ShieldCheck, tone: "orange" as const },
];

const SUPPORTED_FORMATS = [
  "PDF Statements",
  "Scanned Images",
  "Password Protected PDFs",
  "CSV",
  "Excel (.xlsx)",
  "OFX",
  "MT940",
  "XML",
];

export default function ProofStrip() {
  return (
    <div>
      <div className="caldera-proof-grid">
        {PROOF_ITEMS.map(({ label, value, Icon, tone }, idx) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={{ y: -4 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ ...TACTILE_SPRING, delay: idx * 0.05 }}
            className="caldera-panel-cream"
            style={{
              padding: 24,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 20,
              cursor: "default",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span className={`caldera-icon-badge ${tone}`}>
                <Icon size={22} strokeWidth={1.85} aria-hidden="true" />
              </span>
              <span
                className="display-font"
                style={{
                  fontSize: "clamp(32px, 3vw, 44px)",
                  lineHeight: 1,
                  color: tone === "violet" ? "var(--color-violet)" : tone === "orange" ? "var(--color-orange)" : "var(--color-ink)",
                }}
              >
                {value}
              </span>
            </div>
            <div style={{ fontSize: 15, lineHeight: 1.35, fontWeight: 600, color: "var(--color-ink)" }}>{label}</div>
          </motion.div>
        ))}
      </div>

      {/* Format capability strip (no specific bank names) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.4, delay: 0.12, ease: MECHANICAL_EASE }}
        className="caldera-panel-cream"
        style={{
          marginTop: 12,
          padding: "16px 20px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          fontSize: 13,
          fontWeight: 600,
        }}
      >
        {SUPPORTED_FORMATS.map((item) => (
          <motion.span
            key={item}
            whileHover={{ scale: 1.05, backgroundColor: "#070607", color: "#f7f6f2" }}
            transition={TACTILE_SPRING}
            style={{
              padding: "6px 12px",
              borderRadius: 9999,
              background: "var(--color-canvas)",
              color: "var(--color-ink)",
              cursor: "default",
            }}
          >
            {item}
          </motion.span>
        ))}
      </motion.div>
    </div>
  );
}
