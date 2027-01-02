"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, FileSpreadsheet } from "lucide-react";
import { SPRING_DEFAULT, SPRING_MICRO } from "@/lib/motion";
import CapsuleButton from "./CapsuleButton";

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
  const [sampleIdx, setSampleIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSampleIdx((i) => (i + 1) % LIVE_SAMPLES.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, []);

  const sample = LIVE_SAMPLES[sampleIdx];

  return (
    <section
      aria-label="Bankverto platform overview"
      className="caldera-hero-stage"
    >
      {/* Lightweight static dot matrix */}
      <div aria-hidden="true" className="hp-dots" />

      <div className="caldera-hero-grid">
        {/* Left: Crisp Value & Primary Actions */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_DEFAULT}
          className="hp-copy"
        >
          <div className="hp-eyebrow">
            <span aria-hidden="true" className="hp-eyebrow-dot" />
            <span>Source files deleted after save · Verified row math</span>
          </div>

          <h1 className="display-font hp-title">
            AI bank statement converter
            <br />
            to clean books
          </h1>

          <p className="hp-lead">
            Convert PDF, scanned image, CSV, Excel, OFX, QFX, XML, or MT940 statements into clean Excel, CSV, JSON, or TallyPrime XML, with row-by-row balance verification.
          </p>

          <div className="hp-actions">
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
          transition={{ ...SPRING_DEFAULT, delay: 0.06 }}
          className="hp-card"
        >
          <div className="hp-card-head">
            <span className="hp-card-title">Sample ledger conversion</span>

            <div className="hp-tabs" role="tablist" aria-label="Sample statement rail">
              {LIVE_SAMPLES.map((s, idx) => {
                const active = idx === sampleIdx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSampleIdx(idx)}
                    className={`hp-tab${active ? " is-active" : ""}`}
                  >
                    {active && (
                      <motion.span
                        layoutId="hero-sample-pill"
                        transition={SPRING_MICRO}
                        className="hp-tab-pill"
                      />
                    )}
                    <span className="hp-tab-label">{s.rail}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={sampleIdx}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={SPRING_MICRO}
              className="hp-sample-body"
            >
              <div className="hp-raw-box">
                <div className="hp-raw-label">
                  Raw narration ({sample.workspace})
                </div>
                <code className="hp-raw-code">{sample.raw}</code>
              </div>

              <div className="hp-arrow-row">
                <ArrowRight size={13} aria-hidden="true" />
                <span>Plain-English ledger and balance math check</span>
              </div>

              <div className="hp-result-card">
                <div className="hp-result-top">
                  <strong className="hp-result-title">{sample.humanized}</strong>
                  <span className="tabular-nums hp-result-amount">
                    {sample.amount}
                  </span>
                </div>
                <div className="hp-result-meta">
                  <span>{sample.tag}</span>
                  <span className="hp-result-bal tabular-nums">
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
