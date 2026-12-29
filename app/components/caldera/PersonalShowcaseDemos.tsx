"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  RotateCcw,
} from "lucide-react";
import { SPRING_MICRO } from "@/lib/motion";
import styles from "./WorkspaceShowcase.module.css";

const PERSONAL_STEPS = [
  {
    id: "upload",
    num: "01",
    label: "Upload",
    title: "Drop any statement format",
    description:
      "Upload bank or credit card statements in PDF, CSV, Excel, OFX, XML, MT940, or scanned image format. Unlock password-protected PDFs right inside the upload flow.",
    bullets: [
      "Supports digital PDFs, scanned images, and password-protected files",
      "Assign each statement directly to Savings, Current, or Credit Card",
      "Tracks monthly page allowance before extraction starts",
    ],
    previewLabel: "Demo upload queue · Fictional data",
    previewBadge: "Ready to extract",
    rows: [
      { title: "savings_mar_2026_demo.pdf", meta: "Savings · XXXX-4821 · 4 pages · PDF", value: "Unlocked" },
      { title: "cc_statement_mar_2026.pdf", meta: "Credit Card · XXXX-1104 · 3 pages · PDF", value: "Queued" },
    ],
  },
  {
    id: "extract",
    num: "02",
    label: "Extract",
    title: "Structured rows with balance checks",
    description:
      "Bankverto parses dates, narrations, debits, credits, and running balances without relying on brittle bank templates, then checks opening-to-closing math.",
    bullets: [
      "Opening balance + credits − debits checked against closing balance",
      "Rows stay cleanly aligned instead of scrambling columns in Excel",
      "Original raw bank narration is always preserved alongside extracted fields",
    ],
    previewLabel: "Balance check · Savings XXXX-4821",
    previewBadge: "Balanced",
    rows: [
      { title: "Opening balance", meta: "01 Mar 2026", value: "₹1,42,810.00" },
      { title: "Net cash flow", meta: "42 credits & debits", value: "+₹21,550.00" },
      { title: "Closing balance", meta: "31 Mar 2026 · Matches statement", value: "₹1,64,360.00" },
    ],
  },
  {
    id: "clean",
    num: "03",
    label: "Clean",
    title: "Plain-English merchant descriptions",
    description:
      "Cryptic UPI, NEFT, and NACH strings are rewritten into readable merchant names and expense categories. Any manual edit you make stays locked.",
    bullets: [
      "Keeps raw narration accessible for reference and verification",
      "Inline category and description edits are protected from overwrites",
      "Detects recurring UPI AutoPay, Card SI, and NACH mandates automatically",
    ],
    previewLabel: "Cleaned ledger preview · Fictional data",
    previewBadge: "3 categorized",
    rows: [
      { title: "Swiggy Food Delivery", meta: "Food & Dining · from UPI/SWIGGY/6081", value: "−₹486.00" },
      { title: "HDFC Home Loan EMI", meta: "Loans & EMIs · from NACH/HDFC/HOME", value: "−₹34,200.00" },
      { title: "Aarav Mehta Salary Credit", meta: "Income · from NEFT/TECHCORP/SAL", value: "+₹1,18,000.00", positive: true },
    ],
  },
  {
    id: "review",
    num: "04",
    label: "Review",
    title: "Confirm flagged items in one pass",
    description:
      "Low-confidence rows or unclear charges are surfaced for quick review. Confirm descriptions, adjust categories, or mark recurring charges to stop tracking.",
    bullets: [
      "Only uncertain entries ask for your confirmation",
      "Manual overrides stay locked across future views",
      "Suppress false-positive recurring charges in one click",
    ],
    previewLabel: "Needs review · 2 items",
    previewBadge: "Quick review",
    rows: [
      { title: "Cloud Storage Pro", meta: "Recurring UPI AutoPay · Monthly", value: "Confirm" },
      { title: "Kiran General Store", meta: "Suggested: Groceries · Edit if needed", value: "Review" },
    ],
  },
  {
    id: "export",
    num: "05",
    label: "Export",
    title: "Download clean Excel or CSV",
    description:
      "Export your verified, categorized ledger to clean Excel (.xlsx) or CSV whenever you want. Source statement files are automatically removed after processing completes.",
    bullets: [
      "Clean Excel (.xlsx) and CSV downloads ready for spreadsheets",
      "Filter by account, date range, or category before exporting",
      "Automatic raw source-file removal after commit",
    ],
    previewLabel: "Export ready · Fictional data",
    previewBadge: "Source purged",
    rows: [
      { title: "personal_ledger_mar_2026.xlsx", meta: "Summary sheet + clean transactions", value: "XLSX" },
      { title: "personal_ledger_mar_2026.csv", meta: "UTF-8 structured rows with raw narration", value: "CSV" },
    ],
  },
] as const;

export function PersonalWorkflowTutorial() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = PERSONAL_STEPS[activeIndex];

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveIndex((idx + 1) % PERSONAL_STEPS.length);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveIndex((idx - 1 + PERSONAL_STEPS.length) % PERSONAL_STEPS.length);
    }
  };

  return (
    <div className={styles.tutorialShell}>
      <div className={styles.stepTabList} role="tablist" aria-label="Personal Finance workflow steps">
        {PERSONAL_STEPS.map((step, idx) => {
          const selected = idx === activeIndex;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              id={`personal-tab-${step.id}`}
              aria-selected={selected}
              aria-controls={`personal-panel-${step.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveIndex(idx)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`${styles.stepTab} ${selected ? styles.stepTabActive : ""}`}
            >
              {selected ? (
                <motion.span
                  layoutId="personal-step-indicator"
                  transition={SPRING_MICRO}
                  className={styles.stepTabPill}
                />
              ) : null}
              <span className={styles.stepTabContent}>
                <span className={styles.stepNum}>{step.num}</span>
                <span className={styles.stepLabel}>{step.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          id={`personal-panel-${current.id}`}
          role="tabpanel"
          aria-labelledby={`personal-tab-${current.id}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={SPRING_MICRO}
          className={styles.stepPanel}
        >
          <div className={styles.stepCopy}>
            <h3>{current.title}</h3>
            <p>{current.description}</p>
            <ul className={styles.stepBullets}>
              {current.bullets.map((b) => (
                <li key={b}>
                  <Check size={15} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.demoFrame}>
            <div className={styles.demoHeader}>
              <span className={styles.demoLabel}>{current.previewLabel}</span>
              <span className={`${styles.demoBadge} ${styles.demoBadgeOk}`}>
                <CheckCircle2 size={12} aria-hidden="true" />
                {current.previewBadge}
              </span>
            </div>
            <div className={styles.demoList}>
              {current.rows.map((row) => (
                <div key={row.title} className={styles.demoRow}>
                  <div className={styles.demoRowMain}>
                    <span className={styles.demoRowTitle}>{row.title}</span>
                    <span className={styles.demoRowMeta}>{row.meta}</span>
                  </div>
                  <span
                    className={`${styles.demoAmount} ${"positive" in row && row.positive ? styles.demoAmountPositive : ""}`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      <div className={styles.stepNavRow}>
        <button
          type="button"
          className={styles.stepNavBtn}
          disabled={activeIndex === 0}
          onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
        >
          <ChevronLeft size={15} aria-hidden="true" />
          Previous
        </button>
        <span className={styles.stepCounter}>
          Step {activeIndex + 1} of {PERSONAL_STEPS.length}
        </span>
        <button
          type="button"
          className={styles.stepNavBtn}
          disabled={activeIndex === PERSONAL_STEPS.length - 1}
          onClick={() => setActiveIndex((i) => Math.min(PERSONAL_STEPS.length - 1, i + 1))}
        >
          Next
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const NARRATION_SAMPLES = [
  {
    rail: "UPI",
    raw: "UPI/DR/608124903112/SWIGGY/UTIB/swiggy@axisbank/Order 8842",
    clean: "Swiggy Food Delivery",
    category: "Food & Dining",
    amount: "−₹486.00",
  },
  {
    rail: "NEFT",
    raw: "NEFT CR-HDFC0000123-MEHTA TECH PVT LTD-SALARY MAR 2026-N0812",
    clean: "Salary Credit · Mehta Tech Pvt Ltd",
    category: "Income",
    amount: "+₹1,18,000.00",
    positive: true,
  },
  {
    rail: "NACH",
    raw: "ACH D- HDFC BANK HOME LOAN-0000482199-EMI MAR26",
    clean: "HDFC Bank Home Loan EMI",
    category: "Loans & EMIs",
    amount: "−₹34,200.00",
  },
] as const;

export function NarrationToggleDemo() {
  const [mode, setMode] = useState<"clean" | "raw">("clean");

  return (
    <div className={styles.demoFrame}>
      <div className={styles.demoHeader}>
        <span className={styles.demoLabel}>UPI, NEFT &amp; NACH Narrations</span>
        <div className={styles.segmentGroup} role="group" aria-label="Narration display mode">
          {(["clean", "raw"] as const).map((option) => {
            const active = mode === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(option)}
                className={`${styles.segmentBtn} ${active ? styles.segmentBtnActive : ""}`}
              >
                {active ? (
                  <motion.span
                    layoutId="narration-toggle-pill"
                    transition={SPRING_MICRO}
                    className={styles.segmentPill}
                  />
                ) : null}
                <span className={styles.segmentBtnText}>
                  {option === "clean" ? "Plain English" : "Raw bank text"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={SPRING_MICRO}
          className={styles.demoList}
        >
          {NARRATION_SAMPLES.map((item) => (
            <div key={item.rail} className={styles.demoRow}>
              <div className={styles.demoRowMain}>
                {mode === "clean" ? (
                  <>
                    <span className={styles.demoRowTitle}>{item.clean}</span>
                    <span className={styles.demoRowMeta}>
                      {item.rail} · {item.category}
                    </span>
                  </>
                ) : (
                  <>
                    <span className={styles.monoText}>{item.raw}</span>
                    <span className={styles.demoRowMeta}>Original {item.rail} narration preserved</span>
                  </>
                )}
              </div>
              <span
                className={`${styles.demoAmount} ${"positive" in item && item.positive ? styles.demoAmountPositive : ""}`}
              >
                {item.amount}
              </span>
            </div>
          ))}
        </motion.div>
      </AnimatePresence>

      <div className={styles.demoRowMeta} style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <Lock size={13} aria-hidden="true" />
        <span>Manual edits stay locked against automatic overwrites.</span>
      </div>
    </div>
  );
}

const DEMO_ACCOUNTS = [
  {
    id: "savings",
    label: "Savings",
    name: "HDFC Savings · XXXX-4821",
    balance: "₹1,64,360.00",
    statements: "6 statements",
    topCategory: "Loans & EMIs",
    rows: [
      { title: "Salary Credit · Mehta Tech", meta: "Income · 01 Mar", value: "+₹1,18,000.00", positive: true },
      { title: "HDFC Home Loan EMI", meta: "NACH · 05 Mar", value: "−₹34,200.00" },
    ],
  },
  {
    id: "current",
    label: "Current",
    name: "ICICI Current · XXXX-9032",
    balance: "₹2,18,450.00",
    statements: "4 statements",
    topCategory: "Software & Tools",
    rows: [
      { title: "Design Retainer · Fictional Studio", meta: "NEFT · 08 Mar", value: "+₹75,000.00", positive: true },
      { title: "Cloud Hosting Renewal", meta: "Card SI · 12 Mar", value: "−₹4,820.00" },
    ],
  },
  {
    id: "credit",
    label: "Credit Card",
    name: "Axis Credit Card · XXXX-1104",
    balance: "₹18,940.00 due",
    statements: "5 statements",
    topCategory: "Food & Dining",
    rows: [
      { title: "Swiggy Food Delivery", meta: "Food & Dining · 14 Mar", value: "−₹486.00" },
      { title: "Metro Grocery Mart", meta: "Groceries · 16 Mar", value: "−₹2,340.00" },
    ],
  },
] as const;

export function AccountSwitcherDemo() {
  const [selectedId, setSelectedId] = useState<(typeof DEMO_ACCOUNTS)[number]["id"]>("savings");
  const current = DEMO_ACCOUNTS.find((a) => a.id === selectedId) ?? DEMO_ACCOUNTS[0];

  return (
    <div className={styles.demoFrame}>
      <div className={styles.demoHeader}>
        <span className={styles.demoLabel}>Isolated Account View</span>
        <div className={styles.segmentGroup} role="tablist" aria-label="Demo account types">
          {DEMO_ACCOUNTS.map((acc) => {
            const active = acc.id === selectedId;
            return (
              <button
                key={acc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(acc.id)}
                className={`${styles.segmentBtn} ${active ? styles.segmentBtnActive : ""}`}
              >
                {active ? (
                  <motion.span
                    layoutId="personal-account-pill"
                    transition={SPRING_MICRO}
                    className={styles.segmentPill}
                  />
                ) : null}
                <span className={styles.segmentBtnText}>{acc.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={SPRING_MICRO}
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <div className={styles.metricGrid}>
            <div className={styles.metricBox}>
              <div className={styles.metricBoxLabel}>Closing Balance</div>
              <div className={styles.metricBoxVal}>{current.balance}</div>
            </div>
            <div className={styles.metricBox}>
              <div className={styles.metricBoxLabel}>History</div>
              <div className={styles.metricBoxVal}>{current.statements}</div>
            </div>
            <div className={styles.metricBox}>
              <div className={styles.metricBoxLabel}>Top Category</div>
              <div className={styles.metricBoxVal}>{current.topCategory}</div>
            </div>
          </div>

          <div className={styles.demoList}>
            {current.rows.map((row) => (
              <div key={row.title} className={styles.demoRow}>
                <div className={styles.demoRowMain}>
                  <span className={styles.demoRowTitle}>{row.title}</span>
                  <span className={styles.demoRowMeta}>
                    {current.name} · {row.meta}
                  </span>
                </div>
                <span
                  className={`${styles.demoAmount} ${"positive" in row && row.positive ? styles.demoAmountPositive : ""}`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

const DEMO_SUBSCRIPTIONS = [
  {
    id: "cloud",
    name: "Cloud Storage Pro",
    rail: "UPI AutoPay",
    cadence: "Monthly · ₹649.00",
    steps: [
      "Open your UPI app (GPay, PhonePe, or Paytm) and go to AutoPay / Mandates.",
      "Select Cloud Storage Pro and tap Pause or Revoke Mandate.",
      "Confirm with your UPI PIN. The debit stops from the next billing cycle.",
    ],
  },
  {
    id: "gym",
    name: "City Fitness Membership",
    rail: "NACH Mandate",
    cadence: "Quarterly · ₹3,900.00",
    steps: [
      "Request mandate cancellation in writing from the merchant or your bank portal.",
      "Quote the UMRN reference printed in your original statement narration.",
      "Verify the mandate status shows Cancelled before the next debit date.",
    ],
  },
] as const;

export function PersonalSubscriptionDemo() {
  const [suppressed, setSuppressed] = useState<Record<string, boolean>>({});
  const [expandedId, setExpandedId] = useState<string | null>("cloud");

  return (
    <div className={styles.demoFrame}>
      <div className={styles.demoHeader}>
        <span className={styles.demoLabel}>Recurring Mandate Detection</span>
        <span className={styles.demoBadge}>UPI AutoPay · NACH · Card SI</span>
      </div>

      <div className={styles.demoList}>
        {DEMO_SUBSCRIPTIONS.map((sub) => {
          const isRevoked = Boolean(suppressed[sub.id]);
          const isOpen = expandedId === sub.id;
          return (
            <div key={sub.id} style={{ borderTop: sub.id === "cloud" ? "none" : "var(--border-hairline)", padding: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div className={styles.demoRowMain}>
                  <span
                    className={styles.demoRowTitle}
                    style={isRevoked ? { textDecoration: "line-through", opacity: 0.6 } : undefined}
                  >
                    {sub.name}
                  </span>
                  <span className={styles.demoRowMeta}>
                    {sub.rail} · {sub.cadence}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={styles.stepNavBtn}
                    onClick={() => setExpandedId(isOpen ? null : sub.id)}
                  >
                    {isOpen ? "Hide steps" : "Cancel steps"}
                  </button>
                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={() =>
                      setSuppressed((prev) => ({ ...prev, [sub.id]: !prev[sub.id] }))
                    }
                  >
                    {isRevoked ? (
                      <>
                        <RotateCcw size={13} aria-hidden="true" />
                        Restore
                      </>
                    ) : (
                      "Stop tracking"
                    )}
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {isOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={SPRING_MICRO}
                    className={styles.cancelSteps}
                    style={{ marginTop: 12 }}
                  >
                    <strong>Practical {sub.rail} cancel steps</strong>
                    <ol>
                      {sub.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}
