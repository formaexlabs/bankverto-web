"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
} from "lucide-react";
import { SPRING_MICRO } from "@/lib/motion";
import styles from "./WorkspaceShowcase.module.css";

const CA_WORKFLOW_STEPS = [
  {
    id: "client",
    num: "01",
    label: "Create Client",
    title: "Isolate each client and register bank books",
    description:
      "Add a client inside your CA workspace and map each current, savings, and overdraft account to its exact Tally Bank Ledger name so vouchers land in the right book.",
    bullets: [
      "Firm & client-level separation restricted to authorised members",
      "Supports multiple current, savings, and OD accounts per client",
      "Exact Tally Bank Ledger binding (e.g., HDFC Bank - 0423)",
    ],
    previewLabel: "Client registry · Fictional demo",
    previewBadge: "Isolated",
    rows: [
      { title: "Shree Ganesh Traders", meta: "FY 2025-26 · 2 bank accounts mapped", value: "Active" },
      { title: "HDFC Bank - 0423", meta: "Current Account · Tally Bank Ledger", value: "Linked" },
      { title: "ICICI OD - 7710", meta: "Overdraft Account · Tally Bank Ledger", value: "Linked" },
    ],
  },
  {
    id: "fy-upload",
    num: "02",
    label: "Upload FY Statements",
    title: "Track 12-month Apr–Mar continuity",
    description:
      "Upload PDF, scanned image, Excel, CSV, OFX, XML, or MT940 statements against the client account. Immediately spot missing months before reconciliation starts.",
    bullets: [
      "Password-protected PDF unlock handled inline during upload",
      "Monthly coverage tracked across Apr–Mar Indian financial years",
      "Raw source files purged automatically once processing commits",
    ],
    previewLabel: "FY 2025-26 upload check · HDFC 0423",
    previewBadge: "11 / 12 months",
    rows: [
      { title: "Apr 2025 – Oct 2025", meta: "7 monthly PDFs verified", value: "Covered" },
      { title: "Nov 2025", meta: "Statement not yet uploaded", value: "Missing" },
      { title: "Dec 2025 – Mar 2026", meta: "4 monthly PDFs verified", value: "Covered" },
    ],
  },
  {
    id: "masters",
    num: "03",
    label: "Import Tally Masters",
    title: "Bring your Chart of Accounts & rules",
    description:
      "Import your client's TallyPrime Chart of Accounts (.xml or .xlsx) so suggested ledgers match existing masters, and configure narration rules with live previews.",
    bullets: [
      "Imports .xml or .xlsx TallyPrime Chart of Accounts with group checks",
      "Prevents generic 'Bank Account' import errors inside TallyPrime",
      "Narration rules let staff reuse recurring vendor mappings cleanly",
    ],
    previewLabel: "Tally Masters · Shree Ganesh Traders",
    previewBadge: "Validated",
    rows: [
      { title: "Sharma Logistics Pvt Ltd", meta: "Group: Sundry Creditors · Matched", value: "Mapped" },
      { title: "Apex Retail India", meta: "Group: Sundry Debtors · Matched", value: "Mapped" },
      { title: "Bank Charges & GST", meta: "Group: Indirect Expenses · Ready", value: "Mapped" },
    ],
  },
  {
    id: "split-contra",
    num: "04",
    label: "Split & Pair Contras",
    title: "Handle GST splits, TDS, EMIs & Contras",
    description:
      "Split combined charges into balanced Debit/Credit lines and auto-pair cross-bank Contra transfers so the secondary leg is excluded from duplicate posting in Tally.",
    bullets: [
      "1-click split presets for Bank Charges + GST, TDS, and Loan EMIs",
      "Cross-bank Contra pairing flags and excludes duplicate legs",
      "Export unresolved Suspense A/c queries to Excel for client replies",
    ],
    previewLabel: "Balanced voucher preview",
    previewBadge: "Dr = Cr",
    rows: [
      { title: "Bank Charges + 18% GST Split", meta: "Dr Bank Charges ₹1,000 + Dr Input GST ₹180", value: "₹1,180.00" },
      { title: "Contra Pair: HDFC 0423 → ICICI 7710", meta: "Secondary leg excluded from duplicate export", value: "₹2,00,000.00" },
    ],
  },
  {
    id: "export",
    num: "05",
    label: "Export XML / Excel",
    title: "Export balanced TallyPrime XML & Excel",
    description:
      "Run final pre-flight checks and download balanced TallyPrime XML, Clean Excel, CSV, OFX, QFX, or a Suspense Query sheet for unresolved client clarifications.",
    bullets: [
      "TallyPrime XML built with mapped ledgers and voucher types",
      "Clean Excel (.xlsx) summary and transaction register included",
      "Suspense Query round-trip sheet for pending client answers",
    ],
    previewLabel: "Export batch · FY 2025-26",
    previewBadge: "Ready",
    rows: [
      { title: "shree_ganesh_fy26_tally.xml", meta: "Balanced Dr/Cr vouchers + mapped masters", value: "XML" },
      { title: "shree_ganesh_fy26_register.xlsx", meta: "Multi-tab bank ledger & reconciliation", value: "XLSX" },
    ],
  },
] as const;

export function CAWorkflowTutorial() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = CA_WORKFLOW_STEPS[activeIndex];

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveIndex((idx + 1) % CA_WORKFLOW_STEPS.length);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveIndex((idx - 1 + CA_WORKFLOW_STEPS.length) % CA_WORKFLOW_STEPS.length);
    }
  };

  return (
    <div className={styles.tutorialShell}>
      <div className={styles.stepTabList} role="tablist" aria-label="CA workflow steps">
        {CA_WORKFLOW_STEPS.map((step, idx) => {
          const selected = idx === activeIndex;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              id={`ca-tab-${step.id}`}
              aria-selected={selected}
              aria-controls={`ca-panel-${step.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveIndex(idx)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`${styles.stepTab} ${selected ? styles.stepTabActive : ""}`}
            >
              {selected ? (
                <motion.span
                  layoutId="ca-step-indicator"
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
          id={`ca-panel-${current.id}`}
          role="tabpanel"
          aria-labelledby={`ca-tab-${current.id}`}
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
                  <span className={styles.demoAmount}>{row.value}</span>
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
          Step {activeIndex + 1} of {CA_WORKFLOW_STEPS.length}
        </span>
        <button
          type="button"
          className={styles.stepNavBtn}
          disabled={activeIndex === CA_WORKFLOW_STEPS.length - 1}
          onClick={() => setActiveIndex((i) => Math.min(CA_WORKFLOW_STEPS.length - 1, i + 1))}
        >
          Next
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

type MonthStatus = "ok" | "warn" | "missing";

const FY_ACCOUNTS: Record<
  "hdfc" | "icici",
  {
    name: string;
    summary: string;
    months: { m: string; status: MonthStatus; note: string }[];
  }
> = {
  hdfc: {
    name: "HDFC Bank - 0423",
    summary: "10 covered · 1 needs review · 1 missing",
    months: [
      { m: "Apr", status: "ok", note: "38 rows · Closing balance verified" },
      { m: "May", status: "ok", note: "44 rows · Closing balance verified" },
      { m: "Jun", status: "ok", note: "41 rows · Closing balance verified" },
      { m: "Jul", status: "ok", note: "52 rows · Closing balance verified" },
      { m: "Aug", status: "ok", note: "39 rows · Closing balance verified" },
      { m: "Sep", status: "warn", note: "47 rows · 2 suspense entries flagged" },
      { m: "Oct", status: "ok", note: "49 rows · Closing balance verified" },
      { m: "Nov", status: "missing", note: "Statement missing · Request PDF before final export" },
      { m: "Dec", status: "ok", note: "46 rows · Closing balance verified" },
      { m: "Jan", status: "ok", note: "43 rows · Closing balance verified" },
      { m: "Feb", status: "ok", note: "40 rows · Closing balance verified" },
      { m: "Mar", status: "ok", note: "58 rows · Closing balance verified" },
    ],
  },
  icici: {
    name: "ICICI OD - 7710",
    summary: "11 covered · 1 needs review · 0 missing",
    months: [
      { m: "Apr", status: "ok", note: "21 rows · Balance verified" },
      { m: "May", status: "ok", note: "24 rows · Balance verified" },
      { m: "Jun", status: "ok", note: "19 rows · Balance verified" },
      { m: "Jul", status: "ok", note: "28 rows · Balance verified" },
      { m: "Aug", status: "ok", note: "22 rows · Balance verified" },
      { m: "Sep", status: "ok", note: "25 rows · Balance verified" },
      { m: "Oct", status: "ok", note: "27 rows · Balance verified" },
      { m: "Nov", status: "ok", note: "23 rows · Balance verified" },
      { m: "Dec", status: "ok", note: "26 rows · Balance verified" },
      { m: "Jan", status: "warn", note: "31 rows · 1 Contra pair to confirm" },
      { m: "Feb", status: "ok", note: "20 rows · Balance verified" },
      { m: "Mar", status: "ok", note: "29 rows · Balance verified" },
    ],
  },
};

export function FYMatrixDemo() {
  const [account, setAccount] = useState<"hdfc" | "icici">("hdfc");
  const [selectedMonth, setSelectedMonth] = useState("Nov");
  const current = FY_ACCOUNTS[account];
  const activeMonth =
    current.months.find((x) => x.m === selectedMonth) ?? current.months[0];

  return (
    <div className={styles.demoFrame}>
      <div className={styles.demoHeader}>
        <span className={styles.demoLabel}>FY 2025-26 Coverage</span>
        <div className={styles.segmentGroup} role="group" aria-label="Select demo bank account">
          {(["hdfc", "icici"] as const).map((key) => {
            const active = account === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setAccount(key);
                  setSelectedMonth(key === "hdfc" ? "Nov" : "Jan");
                }}
                className={`${styles.segmentBtn} ${active ? styles.segmentBtnActive : ""}`}
              >
                {active ? (
                  <motion.span
                    layoutId="fy-account-pill"
                    transition={SPRING_MICRO}
                    className={styles.segmentPill}
                  />
                ) : null}
                <span className={styles.segmentBtnText}>
                  {key === "hdfc" ? "HDFC 0423" : "ICICI OD 7710"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.fyGrid} role="list" aria-label={`12-month coverage for ${current.name}`}>
        {current.months.map((item) => {
          const isSelected = item.m === activeMonth.m;
          const statusClass =
            item.status === "ok"
              ? styles.fyCellOk
              : item.status === "warn"
                ? styles.fyCellWarn
                : styles.fyCellMissing;
          return (
            <button
              key={item.m}
              type="button"
              onClick={() => setSelectedMonth(item.m)}
              className={`${styles.fyCell} ${statusClass} ${isSelected ? styles.fyCellSelected : ""}`}
              aria-pressed={isSelected}
            >
              <span className={styles.fyCellMonth}>{item.m}</span>
              <span className={styles.fyCellState}>
                {item.status === "ok" ? "OK" : item.status === "warn" ? "Review" : "Missing"}
              </span>
            </button>
          );
        })}
      </div>

      <div className={styles.fyDetailBar}>
        <div>
          <strong>
            {current.name} · {activeMonth.m}:
          </strong>{" "}
          <span style={{ color: "var(--color-muted)" }}>{activeMonth.note}</span>
        </div>
        <span className={styles.demoRowMeta} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          {activeMonth.status === "missing" ? <AlertTriangle size={13} aria-hidden="true" /> : null}
          {current.summary}
        </span>
      </div>
    </div>
  );
}

const SPLIT_MODES = {
  gst: {
    title: "Bank Charges + 18% GST Split",
    subtitle: "Single bank debit split into balanced TallyPrime Dr/Cr voucher lines",
    lines: [
      { ledger: "Bank Charges", dr: "₹1,000.00", cr: "—" },
      { ledger: "Input CGST (9%)", dr: "₹90.00", cr: "—" },
      { ledger: "Input SGST (9%)", dr: "₹90.00", cr: "—" },
      { ledger: "HDFC Bank - 0423", dr: "—", cr: "₹1,180.00" },
    ],
    totalDr: "₹1,180.00",
    totalCr: "₹1,180.00",
  },
  contra: {
    title: "Cross-Bank Contra Pair",
    subtitle: "Internal transfer matched across two books; secondary leg excluded from duplicate export",
    lines: [
      { ledger: "ICICI OD - 7710 (Receiver)", dr: "₹2,00,000.00", cr: "—" },
      { ledger: "HDFC Bank - 0423 (Sender)", dr: "—", cr: "₹2,00,000.00" },
    ],
    totalDr: "₹2,00,000.00",
    totalCr: "₹2,00,000.00",
  },
} as const;

export function SplitContraDemo() {
  const [mode, setMode] = useState<"gst" | "contra">("gst");
  const current = SPLIT_MODES[mode];

  return (
    <div className={styles.demoFrame}>
      <div className={styles.demoHeader}>
        <span className={styles.demoLabel}>Voucher Balance Check</span>
        <div className={styles.segmentGroup} role="group" aria-label="Split and contra demo modes">
          {(["gst", "contra"] as const).map((key) => {
            const active = mode === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(key)}
                className={`${styles.segmentBtn} ${active ? styles.segmentBtnActive : ""}`}
              >
                {active ? (
                  <motion.span
                    layoutId="split-contra-pill"
                    transition={SPRING_MICRO}
                    className={styles.segmentPill}
                  />
                ) : null}
                <span className={styles.segmentBtnText}>
                  {key === "gst" ? "GST Split" : "Contra Pair"}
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
          <div className={`${styles.balanceGrid} ${styles.balanceGridHead}`}>
            <span>Tally Ledger</span>
            <span style={{ textAlign: "right" }}>Debit</span>
            <span style={{ textAlign: "right" }}>Credit</span>
          </div>
          {current.lines.map((line) => (
            <div key={line.ledger} className={styles.balanceGrid}>
              <span className={styles.demoRowTitle} style={{ fontSize: 13 }}>{line.ledger}</span>
              <span className={styles.balanceNum}>{line.dr}</span>
              <span className={styles.balanceNum}>{line.cr}</span>
            </div>
          ))}
          <div className={styles.balanceGrid} style={{ background: "var(--surface-subtle)", fontWeight: 700 }}>
            <span>Balanced Total</span>
            <span className={styles.balanceNum}>{current.totalDr}</span>
            <span className={styles.balanceNum}>{current.totalCr}</span>
          </div>
        </motion.div>
      </AnimatePresence>

      <div className={styles.demoHeader}>
        <span className={styles.demoRowMeta}>{current.subtitle}</span>
        <span className={`${styles.demoBadge} ${styles.demoBadgeOk}`}>
          <CheckCircle2 size={12} aria-hidden="true" />
          Debit = Credit
        </span>
      </div>
    </div>
  );
}

const EXPORT_MODES = [
  {
    id: "xml",
    label: "TallyPrime XML",
    ext: ".xml",
    desc: "Mapped Tally Bank Ledgers, voucher types, and balanced Dr/Cr splits ready to import.",
    items: ["Payment, Receipt & Contra vouchers", "Exact Chart of Accounts ledger names", "Secondary Contra legs excluded"],
  },
  {
    id: "excel",
    label: "Clean Excel",
    ext: ".xlsx",
    desc: "Structured multi-tab workbook for review, working papers, or audit documentation.",
    items: ["Account summary + closing balance check", "Full ledger with raw narration column", "Date-ordered entries ready for pivots"],
  },
  {
    id: "suspense",
    label: "Suspense Sheet",
    ext: ".xlsx",
    desc: "Structured query sheet for unresolved Suspense A/c rows to collect client replies and re-import.",
    items: ["Lists only unresolved rows needing answers", "Re-imports client replies with fuzzy matching", "Updates ledger mappings before XML export"],
  },
] as const;

export function BulkReviewExportDemo() {
  const [selected, setSelected] = useState<(typeof EXPORT_MODES)[number]["id"]>("xml");
  const current = EXPORT_MODES.find((m) => m.id === selected) ?? EXPORT_MODES[0];

  return (
    <div className={styles.demoFrame}>
      <div className={styles.demoHeader}>
        <span className={styles.demoLabel}>Export Format Preview</span>
        <div className={styles.segmentGroup} role="tablist" aria-label="CA export format options">
          {EXPORT_MODES.map((m) => {
            const active = m.id === selected;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelected(m.id)}
                className={`${styles.segmentBtn} ${active ? styles.segmentBtnActive : ""}`}
              >
                {active ? (
                  <motion.span
                    layoutId="ca-export-pill"
                    transition={SPRING_MICRO}
                    className={styles.segmentPill}
                  />
                ) : null}
                <span className={styles.segmentBtnText}>{m.label}</span>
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
          className={styles.demoList}
          style={{ padding: 16, gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className="caldera-icon-badge violet">
                <FileSpreadsheet size={18} aria-hidden="true" />
              </span>
              <div>
                <div className={styles.demoRowTitle}>{current.label}</div>
                <div className={styles.demoRowMeta}>{current.desc}</div>
              </div>
            </div>
            <span className={styles.demoBadge}>{current.ext}</span>
          </div>
          <ul className={styles.stepBullets} style={{ marginTop: 4 }}>
            {current.items.map((item) => (
              <li key={item}>
                <Check size={14} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
