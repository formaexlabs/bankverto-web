"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, FileSpreadsheet, Sparkles } from "lucide-react";
import { MECHANICAL_EASE, TACTILE_SPRING } from "@/lib/motion";
import CapsuleButton from "./CapsuleButton";
import { PulseDot } from "./MotionPrimitives";

const LIVE_SAMPLES = [
  {
    id: "personal",
    workspace: "Personal Finance",
    rail: "UPI",
    raw: "UPI/DR/41298810294/SWIGGY/YESB/food",
    humanized: "UPI Payment to Swiggy for Food Delivery",
    amount: "-₹486.00",
    tag: "Food & Dining",
    balance: "₹1,42,810.50",
  },
  {
    id: "ca",
    workspace: "CA Workspace",
    rail: "NEFT",
    raw: "NEFT-HDFC000412-SHARMA LOGISTICS INV409",
    humanized: "NEFT Settlement to Sharma Logistics Inv #409",
    amount: "-₹1,28,500.00",
    tag: "Sundry Creditors",
    balance: "₹18,74,220.00",
  },
  {
    id: "autopay",
    workspace: "Subscriptions",
    rail: "AUTOPAY",
    raw: "NACH/SI/NETFLIX INDIA/99210481",
    humanized: "Netflix India Monthly Streaming Mandate",
    amount: "-₹649.00",
    tag: "Active Mandate",
    balance: "₹1,42,161.50",
  },
];

export default function HalftonePoster() {
  const glowRef = useRef<HTMLDivElement | null>(null);
  const [sampleIdx, setSampleIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSampleIdx((i) => (i + 1) % LIVE_SAMPLES.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, []);

  function onPointerMove(e: React.PointerEvent<HTMLElement>) {
    const el = glowRef.current;
    if (!el) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    el.style.setProperty("--mx", `${x}%`);
    el.style.setProperty("--my", `${y}%`);
  }

  const sample = LIVE_SAMPLES[sampleIdx];

  return (
    <section
      onPointerMove={onPointerMove}
      aria-label="Bankverto platform overview"
      className="caldera-hero-stage"
    >
      {/* Zero-overhead GPU ambient dot matrix + pointer-reactive aura */}
      <div
        ref={glowRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          backgroundImage:
            "radial-gradient(rgba(7, 6, 7, 0.08) 1.25px, transparent 1.25px), radial-gradient(480px circle at var(--mx, 72%) var(--my, 35%), rgba(252, 80, 0, 0.13), transparent 70%), radial-gradient(520px circle at 20% 80%, rgba(82, 74, 233, 0.1), transparent 70%)",
          backgroundSize: "22px 22px, 100% 100%, 100% 100%",
        }}
      />

      <div className="caldera-hero-grid">
        {/* Left: Crisp Value & Primary Actions */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: MECHANICAL_EASE }}
          style={{ display: "flex", flexDirection: "column", gap: 18 }}
        >
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, alignSelf: "flex-start", padding: "6px 12px", borderRadius: 9999, background: "rgba(252,80,0,0.1)", color: "var(--color-ink)", fontSize: 13, fontWeight: 600 }}>
            <PulseDot color="var(--color-orange)" />
            <span>Zero Raw Files Retained · Verified Row Math</span>
          </div>

          <h1
            className="display-font"
            style={{
              fontSize: "clamp(40px, 5.6vw, 82px)",
              lineHeight: 0.95,
              margin: 0,
              color: "var(--color-ink)",
            }}
          >
            Bank Statements,
            <br />
            Turned Into Clean Books.
          </h1>

          <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, color: "var(--color-muted)", maxWidth: "46ch" }}>
            AI extraction across multiple statement formats. Plain English ledgers for individuals and 12 month TallyPrime workbooks for Chartered Accountants.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, paddingTop: 4 }}>
            <CapsuleButton href="/signup" variant="primary" size="lg">
              <span>Start Free</span>
              <ArrowRight size={17} aria-hidden="true" />
            </CapsuleButton>
            <CapsuleButton href="/ca" variant="outline" size="lg">
              <FileSpreadsheet size={17} aria-hidden="true" />
              <span>Explore CA Workspace</span>
            </CapsuleButton>
          </div>
        </motion.div>

        {/* Right: Elevated Live Humanizer Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: MECHANICAL_EASE }}
          style={{
            background: "#ffffff",
            borderRadius: 20,
            border: "var(--border-hairline)",
            boxShadow: "var(--shadow-low)",
            padding: 22,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--color-ink)" }}>
              <Sparkles size={14} style={{ color: "var(--color-orange)" }} aria-hidden="true" />
              Live Bankverto AI Humanizer
            </span>

            <div style={{ display: "inline-flex", gap: 4, background: "var(--color-canvas)", borderRadius: 9999, padding: 3 }}>
              {LIVE_SAMPLES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSampleIdx(idx)}
                  style={{
                    position: "relative",
                    border: "none",
                    background: "transparent",
                    borderRadius: 9999,
                    padding: "4px 10px",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                    color: idx === sampleIdx ? "var(--color-paper)" : "var(--color-muted)",
                  }}
                >
                  {idx === sampleIdx && (
                    <motion.span
                      layoutId="hero-sample-pill"
                      transition={TACTILE_SPRING}
                      style={{
                        position: "absolute",
                        inset: 0,
                        borderRadius: 9999,
                        background: "var(--color-ink)",
                        zIndex: 0,
                      }}
                    />
                  )}
                  <span style={{ position: "relative", zIndex: 1 }}>{s.rail}</span>
                </button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={sampleIdx}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: MECHANICAL_EASE }}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <div style={{ background: "var(--color-panel)", border: "var(--border-hairline)", borderRadius: 12, padding: "12px 14px" }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)", marginBottom: 4 }}>
                  Raw Narration ({sample.workspace})
                </div>
                <code style={{ fontSize: 13, wordBreak: "break-all" }}>{sample.raw}</code>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--color-violet)", paddingLeft: 4 }}>
                <ArrowRight size={13} aria-hidden="true" />
                <span>Plain English Ledger + Balance Math Check</span>
              </div>

              <div style={{ background: "var(--color-ink)", color: "var(--color-paper)", borderRadius: 14, padding: "16px 18px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", marginBottom: 8 }}>
                  <strong style={{ fontSize: 15, lineHeight: 1.35 }}>{sample.humanized}</strong>
                  <span className="tabular-nums" style={{ fontWeight: 800, fontSize: 16, whiteSpace: "nowrap", color: "var(--color-label-lemon)" }}>
                    {sample.amount}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, opacity: 0.88, flexWrap: "wrap", gap: 8 }}>
                  <span>{sample.tag}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#4ade80", fontWeight: 700 }}>
                    <CheckCircle2 size={13} aria-hidden="true" /> Bal: {sample.balance}
                  </span>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    </section>
  );
}
