"use client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { formatCurrencyDecimal } from "@/lib/decimal-format";
import { filterBankLedgers, readTallyLedgerFile, STANDARD_TALLY_GROUPS, type TallyLedger } from "@/lib/tally-ledgers";
import { MECHANICAL_EASE, STAMP_SPRING } from "@/lib/motion";
import DeleteStatementButton from "@/app/components/DeleteStatementButton";

const FY_MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

export const CAClientKpiStrip = memo(function CAClientKpiStrip({
  pct,
  mapped,
  totalTx,
  totalCredits,
  totalDebits,
  completedDocsCount,
  rulesCount,
}: {
  pct: number;
  mapped: number;
  totalTx: number;
  totalCredits: string;
  totalDebits: string;
  completedDocsCount: number;
  rulesCount: number;
}) {
  return (
    <div className="ca-kpi-grid-compact">
      <div className="workspace-card ca-kpi-card-compact">
        <div className="ca-kpi-label-sm">Tally Mapped</div>
        <div className="ca-kpi-value-sm">
          {pct}% <span className="ca-kpi-sub">({mapped}/{totalTx})</span>
        </div>
      </div>
      <div className="workspace-card ca-kpi-card-compact">
        <div className="ca-kpi-label-sm">Total Credits</div>
        <div className="ca-kpi-value-sm is-verified">
          {totalCredits}
        </div>
      </div>
      <div className="workspace-card ca-kpi-card-compact">
        <div className="ca-kpi-label-sm">Total Debits</div>
        <div className="ca-kpi-value-sm">
          {totalDebits}
        </div>
      </div>
      <div className="workspace-card ca-kpi-card-compact">
        <div className="ca-kpi-label-sm">Statements &amp; Rules</div>
        <div className="ca-kpi-value-sm">
          {completedDocsCount} <span className="ca-kpi-sub">docs · {rulesCount} rules</span>
        </div>
      </div>
    </div>
  );
});

export const CAClientFyStrip = memo(function CAClientFyStrip({
  clientId,
  clientName,
  workspaceId,
  fy,
  documents,
  coverage,
  onToggleBreakMonth,
  onStatementDeleted,
}: {
  clientId: string;
  clientName: string;
  workspaceId: string;
  fy: number;
  documents: any[];
  coverage: any;
  onToggleBreakMonth: (ym: string) => void;
  onStatementDeleted: () => Promise<void>;
}) {
  const [copiedReminder, setCopiedReminder] = useState(false);

  const missingList = useMemo<string[]>(
    () => (coverage?.accounts?.[0]?.missingMonths as string[] | undefined) ?? [],
    [coverage],
  );

  const monthCells = useMemo(() => {
    const hasVerifiedAccounts = (coverage?.accounts || []).length > 0;
    const bridges = coverage?.bridges || [];
    const hasDocs = documents.length > 0;
    return FY_MONTHS.map((label, idx) => {
      const monthNum = ((3 + idx) % 12) + 1;
      const yearNum = idx < 9 ? fy : fy + 1;
      const ym = `${yearNum}-${String(monthNum).padStart(2, "0")}`;
      const isMissing = !hasVerifiedAccounts || missingList.includes(ym) || !hasDocs;
      const hasBreak = bridges.some((b: any) => {
        if (b.matches !== false) return false;
        const dateRefs = [b.ym, b.month, b.from_month, b.to_month, b.period_end, b.next_period_start, b.previous_end, b.next_start]
          .filter((val): val is string => typeof val === "string" && val.length >= 7);
        return dateRefs.length === 0 || dateRefs.some((ref) => ref.slice(0, 7) === ym);
      });
      const state: "red" | "grey" | "green" = !isMissing && hasBreak ? "red" : isMissing ? "grey" : "green";
      return { label, yearNum, ym, state };
    });
  }, [coverage, documents.length, fy, missingList]);

  function copyWhatsAppReminder() {
    const text = `Hi ${clientName}, for FY ${fy}-${String(fy + 1).slice(-2)} accounting, please share bank statements for: ${missingList.length ? missingList.join(", ") : "pending months"}.`;
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedReminder(true);
    setTimeout(() => setCopiedReminder(false), 1800);
  }

  return (
    <div className="workspace-card">
      <div className="ca-fy-head">
        <div className="ca-fy-title-row">
          <strong className="ca-fy-title">12-Month FY Coverage Strip (Apr–Mar)</strong>
          <span className="ca-fy-legend">
            Green = Verified · Red = Balance Break · Grey = Missing Month
          </span>
        </div>
        <button
          type="button"
          onClick={copyWhatsAppReminder}
          className={`capsule-btn ca-btn-reminder ${copiedReminder ? "is-copied" : ""}`}
        >
          <AnimatePresence mode="wait">
            <motion.span key={copiedReminder ? "copied" : "copy"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {copiedReminder ? "Copied Missing Months ✓" : "Copy WhatsApp Reminder"}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>

      <div className="ca-fy-month-grid">
        {monthCells.map(({ label, yearNum, ym, state }) => {
          if (state === "grey") {
            return (
              <Link
                key={ym}
                href={`/ca/upload?clientId=${encodeURIComponent(clientId)}&month=${ym}`}
                className="workspace-pill grey ca-fy-cell"
                title={`Missing ${label} ${yearNum} — click to upload`}
              >
                {label}
              </Link>
            );
          }
          if (state === "red") {
            return (
              <button
                key={ym}
                type="button"
                onClick={() => onToggleBreakMonth(ym)}
                className="workspace-pill red ca-fy-cell-btn"
                title="Balance break detected between adjacent statements. Click to filter"
              >
                {label}
              </button>
            );
          }
          return (
            <span key={ym} className="workspace-pill green ca-fy-cell">
              {label}
            </span>
          );
        })}
      </div>

      {documents.length > 0 && (
        <div className="ca-fy-docs">
          {documents.map((doc: any) => (
            <div key={doc.id} className="ca-fy-doc-item">
              <Link
                href={`/ca/documents/${doc.id}?workspaceId=${encodeURIComponent(workspaceId)}`}
                className={`workspace-pill ca-fy-doc-link ${doc.status === "completed" ? "green" : "lemon"}`}
              >
                {doc.original_filename} ({doc.page_count ?? "?"}p · {doc.status})
              </Link>
              <DeleteStatementButton
                documentId={doc.id}
                filename={doc.original_filename}
                workspaceId={workspaceId}
                buttonClassName="workspace-pill red workspace-pill-btn"
                onDeleted={onStatementDeleted}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

const CAClientTxRow = memo(function CAClientTxRow({
  tx,
  clientId,
  isSelected,
  isFlashed,
  onSelectTx,
  onToggleSelected,
  onSaveDescription,
  onSaveTallyOverride,
  onPromptRule,
}: {
  tx: any;
  clientId: string;
  isSelected: boolean;
  isFlashed: boolean;
  onSelectTx: (tx: any) => void;
  onToggleSelected: (id: string, checked: boolean) => void;
  onSaveDescription: (tx: any, nextDesc: string) => Promise<void>;
  onSaveTallyOverride: (tx: any, ledger: string | null, voucherType: string | null) => Promise<void>;
  onPromptRule: (pattern: string, ledger: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftDesc, setDraftDesc] = useState("");

  function commitDescription() {
    setEditing(false);
    void onSaveDescription(tx, draftDesc);
  }

  return (
    <tr
      onClick={() => onSelectTx(tx)}
      className={isFlashed ? "workspace-ledger-row-flash ca-table-row-click" : "ca-table-row-click"}
    >
      <td onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          aria-label={`Select ${tx.humanized_description}`}
          checked={isSelected}
          onChange={(e) => onToggleSelected(tx.id, e.target.checked)}
        />
      </td>
      <td className="ca-table-date">
        {tx.transaction_date}
      </td>
      <td className="ca-table-col-desc" onClick={(e) => e.stopPropagation()}>
        {editing ? (
          <input
            autoFocus
            className="workspace-input"
            value={draftDesc}
            onChange={(e) => setDraftDesc(e.target.value)}
            onBlur={commitDescription}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitDescription();
              if (e.key === "Escape") setEditing(false);
            }}
          />
        ) : (
          <div
            onClick={() => {
              setEditing(true);
              setDraftDesc(tx.humanized_description);
            }}
            title={`Raw narration: ${tx.raw_narration}`}
            className="ca-table-desc-row"
          >
            <span>{tx.humanized_description}</span>
            {tx.humanized_source === "manual_override" && (
              <span className="workspace-pill lemon">
                Locked
              </span>
            )}
            {Array.isArray(tx.compliance_tags) && tx.compliance_tags.length > 0 && (
              <span className="ca-table-tag-row">
                {tx.compliance_tags.map((tag: string) => (
                  <span key={tag} className="workspace-pill red ca-table-tag">
                    {tag.replace(/_/g, " ")}
                  </span>
                ))}
              </span>
            )}
          </div>
        )}
      </td>
      <td onClick={(e) => e.stopPropagation()}>
        <input
          key={`${tx.id}-${tx.ledger_account ?? ""}`}
          list={`ledgers-${clientId}`}
          className="workspace-input ca-table-input"
          defaultValue={tx.ledger_account || ""}
          placeholder={tx.suggested_ledger ? `AI: ${tx.suggested_ledger}` : "Select Tally Ledger"}
          title={tx.tally_primary_group ? `Tally Group: ${tx.tally_primary_group}` : undefined}
          onBlur={(e) => {
            const val = e.target.value.trim();
            if (val && val !== tx.ledger_account) {
              void onSaveTallyOverride(tx, val, tx.voucher_type);
              const pattern = (tx.raw_narration || "").split(/[/|\s]/)[0];
              if (pattern.length >= 3) onPromptRule(pattern, val);
            }
          }}
        />
        {!tx.ledger_account && tx.suggested_ledger && (
          <button
            type="button"
            onClick={() => void onSaveTallyOverride(tx, tx.suggested_ledger, tx.voucher_type)}
            className="workspace-pill ca-table-suggest-btn"
            title={tx.tally_primary_group ? `Accept AI suggestion (${tx.tally_primary_group})` : "Accept AI ledger suggestion"}
          >
            Use {tx.suggested_ledger}
          </button>
        )}
      </td>
      <td onClick={(e) => e.stopPropagation()}>
        <select
          className="workspace-input ca-table-select"
          value={tx.voucher_type}
          onChange={(e) => void onSaveTallyOverride(tx, tx.ledger_account, e.target.value)}
        >
          <option value="Payment">Payment</option>
          <option value="Receipt">Receipt</option>
          <option value="Contra">Contra</option>
        </select>
      </td>
      <td
        className={`ca-table-num-bold ${tx.direction === "credit" ? "is-credit" : ""}`}
      >
        {tx.direction === "credit" ? "+" : "-"}
        {formatCurrencyDecimal(String(tx.amount), tx.currency || "INR")}
      </td>
      <td>
        <div className="ca-actions-xs">
          {tx.ca_flagged_for_query && (
            <motion.span initial={{ scale: 0.7 }} animate={{ scale: 1 }} transition={STAMP_SPRING} className="workspace-pill red">
              FLAGGED
            </motion.span>
          )}
          {!tx.ca_flagged_for_query && (
            <span className={`workspace-pill ${tx.review_required ? "lemon" : "green"}`}>
              {tx.review_required ? "Review" : "Ready"}
            </span>
          )}
        </div>
      </td>
    </tr>
  );
});

export const CAClientLedgerSection = memo(function CAClientLedgerSection({
  clientId,
  transactions,
  invoices,
  totalTransactions,
  totalInvoices,
  tallyLedgers,
  breakDateFilter,
  clearBreakDateFilter,
  flashId,
  aiMappableCount,
  applyingAi,
  onApplyAllAiSuggestions,
  onSelectTx,
  onSaveDescription,
  onSaveTallyOverride,
  onSaveClientRule,
  onBulkAssignLedger,
}: {
  clientId: string;
  transactions: any[];
  invoices: any[];
  /** Exact server-side totals (the same figures as the page banners); null when the server did not report one. */
  totalTransactions: number | null;
  totalInvoices: number | null;
  tallyLedgers: TallyLedger[];
  breakDateFilter: string | null;
  clearBreakDateFilter: () => void;
  flashId: string | null;
  aiMappableCount: number;
  applyingAi: boolean;
  onApplyAllAiSuggestions: () => Promise<void>;
  onSelectTx: (tx: any) => void;
  onSaveDescription: (tx: any, nextDesc: string) => Promise<void>;
  onSaveTallyOverride: (tx: any, ledger: string | null, voucherType: string | null) => Promise<void>;
  onSaveClientRule: (pattern: string, ledger: string) => Promise<void>;
  onBulkAssignLedger: (selectedIds: string[], ledger: string) => Promise<boolean>;
}) {
  const [tab, setTab] = useState<"needs_review" | "all" | "flagged" | "invoices">("needs_review");
  const [searchQuery, setSearchQuery] = useState("");
  const [voucherFilter, setVoucherFilter] = useState<"all" | "Payment" | "Receipt" | "Contra">("all");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 100;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLedger, setBulkLedger] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [rulePrompt, setRulePrompt] = useState<{ pattern: string; ledger: string } | null>(null);

  const flaggedLoaded = useMemo(
    () => transactions.filter((t) => t.ca_flagged_for_query).length,
    [transactions],
  );
  // Badges show server totals, never the length of whichever rows happen to be loaded.
  const allCount = totalTransactions ?? transactions.length;
  const invoiceCount = totalInvoices ?? invoices.length;
  // No server aggregate exists for flagged rows, so it is only exact once every row is loaded.
  const flaggedLabel = allCount > transactions.length ? `${flaggedLoaded}+` : String(flaggedLoaded);

  const filteredTx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      if (breakDateFilter && !String(t.transaction_date).startsWith(breakDateFilter)) return false;
      if (voucherFilter !== "all" && t.voucher_type !== voucherFilter) return false;
      if (tab === "flagged" && !t.ca_flagged_for_query) return false;
      if (tab === "needs_review" && !t.review_required && t.ledger_account) return false;
      if (q) {
        const hay = `${t.transaction_label || ""} ${t.humanized_description || ""} ${t.raw_narration || ""} ${t.ledger_account || ""} ${t.suggested_ledger || ""} ${t.amount ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, tab, breakDateFilter, voucherFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredTx.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedTx = useMemo(
    () => filteredTx.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filteredTx, safePage],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const handleToggleSelected = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((item) => item !== id)));
  }, []);

  const handlePromptRule = useCallback((pattern: string, ledger: string) => {
    setRulePrompt({ pattern, ledger });
  }, []);

  async function handleBulkAssign() {
    const ledger = bulkLedger.trim();
    if (!ledger || selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    try {
      const ok = await onBulkAssignLedger(selectedIds, ledger);
      if (ok) {
        setSelectedIds([]);
        setBulkLedger("");
      }
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="workspace-card ca-table-card">
      <div className="ca-table-toolbar-compact">
        <div className="ca-actions-sm">
          {(
            [
              ["needs_review", `Needs Review`],
              ["all", `All (${allCount.toLocaleString("en-IN")})`],
              ["flagged", `Flagged (${flaggedLabel})`],
              ...(invoiceCount > 0 ? [["invoices", `Invoices (${invoiceCount.toLocaleString("en-IN")})`] as const] : []),
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => { setTab(id); setPage(0); }}
              className={`capsule-btn ca-btn-tab ${tab === id ? "is-active" : ""}`}
            >
              {label}
            </button>
          ))}
          {breakDateFilter && (
            <button type="button" onClick={() => { clearBreakDateFilter(); setPage(0); }} className="workspace-pill red ca-break-pill">
              Break Filter: {breakDateFilter} ×
            </button>
          )}
        </div>

        {tab !== "invoices" && (
          <div className="ca-actions-sm">
            <input
              type="search"
              className="workspace-input ca-search-input-sm"
              placeholder="Search narration or ledger…"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
            />
            <select
              className="workspace-input ca-filter-select-sm"
              value={voucherFilter}
              onChange={(e) => { setVoucherFilter(e.target.value as any); setPage(0); }}
            >
              <option value="all">All Vouchers</option>
              <option value="Payment">Payment</option>
              <option value="Receipt">Receipt</option>
              <option value="Contra">Contra</option>
            </select>
            {aiMappableCount > 0 && (
              <button
                type="button"
                disabled={applyingAi}
                onClick={() => void onApplyAllAiSuggestions()}
                className="capsule-btn capsule-primary ca-btn-ai"
              >
                {applyingAi ? "Applying AI…" : `Apply AI Ledgers (${aiMappableCount})`}
              </button>
            )}
          </div>
        )}
      </div>

      {rulePrompt && (
        <div className="workspace-rule-banner">
          <span className="ca-text-13">
            Save as Client Rule: If narration contains <strong>{rulePrompt.pattern}</strong> → <strong>{rulePrompt.ledger}</strong>
          </span>
          <div className="ca-actions-sm">
            <button
              type="button"
              onClick={() => {
                const current = rulePrompt;
                setRulePrompt(null);
                void onSaveClientRule(current.pattern, current.ledger);
              }}
              className="capsule-btn capsule-primary capsule-xs"
            >
              Save &amp; Apply Rule
            </button>
            <button type="button" onClick={() => setRulePrompt(null)} className="capsule-btn capsule-outline capsule-xs">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {selectedIds.length > 0 && tab !== "invoices" && (
        <div className="workspace-bulk-bar">
          <strong className="ca-text-13">{selectedIds.length} selected</strong>
          <input
            list={`ledgers-${clientId}`}
            className="workspace-input ca-bulk-input"
            placeholder="Assign Tally Ledger…"
            value={bulkLedger}
            onChange={(e) => setBulkLedger(e.target.value)}
          />
          <button type="button" disabled={bulkBusy || !bulkLedger.trim()} onClick={() => void handleBulkAssign()} className="capsule-btn capsule-primary capsule-xs">
            {bulkBusy ? "Updating…" : "Assign to Selected"}
          </button>
          <button type="button" onClick={() => setSelectedIds([])} className="capsule-btn capsule-outline capsule-xs">
            Clear
          </button>
        </div>
      )}

      {tab === "invoices" ? (
        <div className="ca-table-pad">
          {invoices.length === 0 ? (
            <p className="ca-helper-sm">No debtor or creditor invoices recorded for this client yet.</p>
          ) : (
            <table className="workspace-ledger-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Counterparty</th>
                  <th>Date</th>
                  <th>Due Date</th>
                  <th className="ca-table-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv: any) => (
                  <tr key={inv.id}>
                    <td><strong>{inv.invoice_number}</strong></td>
                    <td>{inv.counterparty}</td>
                    <td className="tabular-nums">{inv.invoice_date}</td>
                    <td className="tabular-nums">{inv.due_date ?? "—"}</td>
                    <td className="ca-table-num-bold">
                      {formatCurrencyDecimal(String(inv.amount), inv.currency || "INR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <table className="workspace-ledger-table">
          <thead>
            <tr>
              <th className="ca-table-col-check">
                <input
                  type="checkbox"
                  aria-label="Select all visible rows"
                  checked={pagedTx.length > 0 && pagedTx.every((t) => selectedSet.has(t.id))}
                  onChange={(e) => {
                    if (e.target.checked) setSelectedIds((prev) => [...new Set([...prev, ...pagedTx.map((t) => t.id)])]);
                    else {
                      const pageIds = new Set(pagedTx.map((t) => t.id));
                      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
                    }
                  }}
                />
              </th>
              <th>Date</th>
              <th>Description (Click to Edit · Q to Flag)</th>
              <th>Tally Ledger</th>
              <th>Voucher</th>
              <th className="ca-table-num">Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {pagedTx.length === 0 ? (
              <tr>
                <td colSpan={7} className="ca-table-empty">
                  No rows in this view.
                </td>
              </tr>
            ) : (
              pagedTx.map((tx) => (
                <CAClientTxRow
                  key={tx.id}
                  tx={tx}
                  clientId={clientId}
                  isSelected={selectedSet.has(tx.id)}
                  isFlashed={flashId === tx.id}
                  onSelectTx={onSelectTx}
                  onToggleSelected={handleToggleSelected}
                  onSaveDescription={onSaveDescription}
                  onSaveTallyOverride={onSaveTallyOverride}
                  onPromptRule={handlePromptRule}
                />
              ))
            )}
          </tbody>
        </table>
      )}

      {tab !== "invoices" && filteredTx.length > PAGE_SIZE && (
        <div className="pagination ca-table-pagination">
          <span className="tabular-nums">
            Showing {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filteredTx.length)} of {filteredTx.length} rows
          </span>
          <div>
            <button
              type="button"
              className="capsule-btn capsule-outline ca-btn-page"
              disabled={safePage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="capsule-btn capsule-outline ca-btn-page"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}

      <datalist id={`ledgers-${clientId}`}>
        {tallyLedgers.map((l) => (
          <option key={l.name} value={l.name} />
        ))}
      </datalist>
    </div>
  );
});

export const CAClientEvidenceDrawer = memo(function CAClientEvidenceDrawer({
  selectedTx,
  workspaceId,
  onClose,
  onToggleFlag,
}: {
  selectedTx: any | null;
  workspaceId: string;
  onClose: () => void;
  onToggleFlag: (tx: any) => Promise<void>;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!selectedTx) return;
    if (!restoreFocusRef.current) {
      restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (
        e.key.toLowerCase() === "q" &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        void onToggleFlag(selectedTx);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedTx, onClose, onToggleFlag]);

  useEffect(() => {
    if (!selectedTx && restoreFocusRef.current) {
      const target = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (target.isConnected) requestAnimationFrame(() => target.focus());
    }
  }, [selectedTx]);

  return (
    <AnimatePresence>
      {selectedTx && (
        <motion.aside
          role="dialog"
          aria-modal="true"
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ duration: 0.26, ease: MECHANICAL_EASE }}
          aria-label="PDF Evidence Drawer"
          className="ca-evidence-drawer"
        >
          <div>
            <div className="ca-evidence-head">
              <strong className="display-font ca-evidence-title">
                Source Statement Proof
              </strong>
              <button ref={closeBtnRef} type="button" onClick={onClose} className="capsule-btn capsule-outline ca-btn-close-sm">
                Close
              </button>
            </div>

            {selectedTx.source_deleted_at ? (
              <div className="status-banner ca-evidence-banner">
                Raw PDF purged post-extraction (Zero Raw Files Retained). Source page {selectedTx.source_page ?? "—"}, row {selectedTx.source_row ?? "—"} verified.
              </div>
            ) : selectedTx.source_bbox ? (
              <img
                src={`/api/documents/${selectedTx.document_id}/source-crop?transactionId=${selectedTx.id}&workspaceId=${encodeURIComponent(workspaceId)}`}
                alt="Statement source snippet"
                className="ca-evidence-crop"
              />
            ) : (
              <div className="status-banner warn ca-evidence-banner">
                Page {selectedTx.source_page ?? "—"}, Row {selectedTx.source_row ?? "—"} · {selectedTx.document_filename}
              </div>
            )}

            <div className="ca-evidence-label">
              Immutable Raw Narration
            </div>
            <p className="workspace-subcard ca-evidence-raw">
              {selectedTx.raw_narration}
            </p>

            <div className="ca-evidence-label">
              Humanized Description
            </div>
            <p className="ca-evidence-desc">{selectedTx.humanized_description}</p>
          </div>

          <div className="ca-actions">
            <button type="button" onClick={() => void onToggleFlag(selectedTx)} className="capsule-btn capsule-primary ca-btn-flex">
              {selectedTx.ca_flagged_for_query ? "Unflag Query (Q)" : "Flag for Client Query (Q)"}
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
});

export const CAClientTallyDrawer = memo(function CAClientTallyDrawer({
  open,
  workspaceId,
  clientId,
  tallyCompany,
  setTallyCompany,
  enforceCompanyName,
  setEnforceCompanyName,
  tallyBank,
  setTallyBank,
  tallySuspense,
  setTallySuspense,
  tallyLedgers,
  setTallyLedgers,
  rules,
  tallyStatus,
  setTallyStatus,
  onProfileSaved,
  onToggleRule,
  onDeleteRule,
  onClose,
}: {
  open: boolean;
  workspaceId: string;
  clientId: string;
  tallyCompany: string;
  setTallyCompany: (v: string) => void;
  enforceCompanyName: boolean;
  setEnforceCompanyName: (v: boolean) => void;
  tallyBank: string;
  setTallyBank: (v: string) => void;
  tallySuspense: string;
  setTallySuspense: (v: string) => void;
  tallyLedgers: TallyLedger[];
  setTallyLedgers: (updater: (prev: TallyLedger[]) => TallyLedger[]) => void;
  rules: any[];
  tallyStatus: string;
  setTallyStatus: (v: string) => void;
  onProfileSaved: (profile: any) => void;
  onToggleRule: (rule: any) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
  onClose: () => void;
}) {
  const [newLedgerName, setNewLedgerName] = useState("");
  const [newLedgerGroup, setNewLedgerGroup] = useState("Indirect Expenses");
  const [tallyError, setTallyError] = useState("");
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const target = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (target?.isConnected) requestAnimationFrame(() => target.focus());
    };
  }, [open, onClose]);

  if (!open) return null;

  function ensureRequiredLedgers(list: TallyLedger[]): TallyLedger[] {
    const seen = new Set(list.map((l) => l.name.toLowerCase()));
    const next = [...list];
    const bank = tallyBank.trim();
    const suspense = tallySuspense.trim();
    if (bank && !seen.has(bank.toLowerCase())) {
      next.push({ name: bank, group: "Bank Accounts" });
      seen.add(bank.toLowerCase());
    }
    if (suspense && !seen.has(suspense.toLowerCase())) {
      next.push({ name: suspense, group: "Suspense A/c" });
    }
    return next;
  }

  async function importTallyMastersFile(file: File | null) {
    if (!file) return;
    setTallyError("");
    setTallyStatus("");
    try {
      const parsed = await readTallyLedgerFile(file);
      const merged = ensureRequiredLedgers(parsed);
      setTallyLedgers(() => merged);
      setTallyStatus(`Imported ${parsed.length} ledgers from ${file.name}. Click "Save Tally Masters Profile" to apply.`);
    } catch (e) {
      setTallyError(e instanceof Error ? e.message : "Could not read Tally ledger file.");
    }
  }

  function addCustomLedger() {
    const name = newLedgerName.trim();
    if (!name) return;
    if (tallyLedgers.some((l) => l.name.toLowerCase() === name.toLowerCase())) {
      setTallyError(`Ledger "${name}" is already in the list.`);
      return;
    }
    setTallyError("");
    setTallyLedgers((prev) => [...prev, { name, group: newLedgerGroup.trim() || null }]);
    setNewLedgerName("");
  }

  async function saveTallyProfile() {
    setTallyError("");
    setTallyStatus("");
    if (!tallyBank.trim() || !tallySuspense.trim()) {
      setTallyError("Enter Primary Bank Ledger and Suspense Ledger.");
      return;
    }
    const ledgers = ensureRequiredLedgers(tallyLedgers);
    const res = await fetch(`/api/ca/tally-profile?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company: tallyCompany.trim(),
        bankLedger: tallyBank.trim(),
        suspenseLedger: tallySuspense.trim(),
        ledgers,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setTallyLedgers(() => ledgers);
      onProfileSaved({ company: tallyCompany.trim(), bank_ledger: tallyBank.trim(), suspense_ledger: tallySuspense.trim(), ledgers });
      setTallyStatus(`Saved Tally Masters profile (${ledgers.length} ledgers).`);
    } else {
      setTallyError(body.error || "Could not save Tally profile.");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tally Setup and Rules"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="workspace-drawer-backdrop"
    >
      <div className="ca-drawer-panel">
        <div className="ca-card-row-tight">
          <h2 className="caldera-compact-heading">Tally Setup &amp; Rules</h2>
          <button ref={closeBtnRef} type="button" className="capsule-btn capsule-outline" onClick={onClose}>
            Close
          </button>
        </div>
        {tallyStatus && <div className="status-banner ok">{tallyStatus}</div>}
        {tallyError && <div className="status warn" role="alert">{tallyError}</div>}
        <label className="ca-field">
          Tally Company Name (optional metadata)
          <input className="workspace-input" value={tallyCompany} onChange={(e) => setTallyCompany(e.target.value)} placeholder="e.g. Sharma Logistics Pvt Ltd" />
        </label>
        <label className="ca-check-row-muted">
          <input type="checkbox" checked={enforceCompanyName} onChange={(e) => setEnforceCompanyName(e.target.checked)} />
          Enforce exact Tally Company Name match during XML import
        </label>
        <label className="ca-field">
          Primary Bank Ledger
          <input className="workspace-input" list="ca-bank-ledgers" value={tallyBank} onChange={(e) => setTallyBank(e.target.value)} placeholder="e.g. HDFC Bank - 0423" />
          <datalist id="ca-bank-ledgers">
            {filterBankLedgers(tallyLedgers).map((l) => (
              <option key={l.name} value={l.name}>{l.group || "Bank Accounts"}</option>
            ))}
          </datalist>
        </label>
        <label className="ca-field">
          Default Suspense Ledger
          <input className="workspace-input" value={tallySuspense} onChange={(e) => setTallySuspense(e.target.value)} />
        </label>

        <div className="workspace-well ca-card-stack-sm">
          <strong className="ca-text-13">Import Tally Chart of Accounts (.xml or .xlsx)</strong>
          <input
            type="file"
            accept=".xml,.xlsx"
            onChange={(e) => void importTallyMastersFile(e.target.files?.[0] || null)}
            className="ca-file-input"
          />
          <div className="ca-actions-xs">
            <input
              className="workspace-input ca-flex-input-sm"
              placeholder="Add ledger manually…"
              value={newLedgerName}
              onChange={(e) => setNewLedgerName(e.target.value)}
            />
            <select
              className="workspace-input ca-filter-select-sm"
              value={newLedgerGroup}
              onChange={(e) => setNewLedgerGroup(e.target.value)}
            >
              {STANDARD_TALLY_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
            <button type="button" onClick={addCustomLedger} className="capsule-btn capsule-outline capsule-sm">
              Add
            </button>
          </div>
          <p className="ca-helper-xs">
            Loaded Ledgers: <strong>{tallyLedgers.length}</strong> (powers autocomplete &amp; strict Tally validation)
          </p>
        </div>

        <button type="button" onClick={() => void saveTallyProfile()} className="capsule-btn capsule-primary">
          Save Tally Masters Profile
        </button>

        <div className="ca-form-section">
          <strong className="ca-text-13">Active Client Rules ({rules.length})</strong>
          {rules.length === 0 ? (
            <p className="ca-helper-xs">
              Edit any Tally Ledger in the table to create a reusable auto-mapping rule.
            </p>
          ) : (
            rules.map((rule: any) => (
              <div key={rule.id} className="workspace-subcard ca-rule-card">
                <div className="ca-rule-copy">
                  <div className="ca-rule-pattern">{rule.pattern}</div>
                  <div className="ca-rule-target">→ {rule.ledger_account || rule.merchant_name || "Rule"}</div>
                </div>
                <div className="ca-rule-actions">
                  <button type="button" onClick={() => void onToggleRule(rule)} className="capsule-btn capsule-outline capsule-xs">
                    {rule.enabled ? "Enabled" : "Paused"}
                  </button>
                  <button type="button" onClick={() => void onDeleteRule(rule.id)} className="capsule-btn capsule-outline capsule-xs ca-btn-danger-text">
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
});

export const CAClientExportModal = memo(function CAClientExportModal({
  open,
  fy,
  workspaceId,
  clientId,
  completedDocs,
  tallyCompany,
  enforceCompanyName,
  tallyBank,
  tallySuspense,
  onNeedTallySetup,
  onClose,
}: {
  open: boolean;
  fy: number;
  workspaceId: string;
  clientId: string;
  completedDocs: any[];
  tallyCompany: string;
  enforceCompanyName: boolean;
  tallyBank: string;
  tallySuspense: string;
  onNeedTallySetup: () => void;
  onClose: () => void;
}) {
  const [selectedDocId, setSelectedDocId] = useState<string>(() => completedDocs[0]?.id || "");
  const [exportPreview, setExportPreview] = useState<{
    count: number;
    ready: number;
    issueCount: number;
    issues: Array<{ id: string; message: string }>;
    unmappedCount?: number;
    unmappedLedgers?: Array<{ name: string; source: string; suggestedGroup: string; count: number }>;
    masterOptions?: { names: string[]; groups: string[] };
  } | null>(null);
  const [masterGroups, setMasterGroups] = useState<Record<string, string>>({});
  const [mastersExporting, setMastersExporting] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [tallyExporting, setTallyExporting] = useState<"tally_xml" | "tally_xlsx" | null>(null);
  const [actionError, setActionError] = useState("");
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      const target = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (target?.isConnected) requestAnimationFrame(() => target.focus());
    };
  }, [open, onClose]);

  const loadExportPreview = useCallback(
    async (docIdOverride?: string) => {
      const docId = docIdOverride || selectedDocId || completedDocs[0]?.id;
      const company = tallyCompany.trim();
      const bankLedger = tallyBank.trim();
      const suspenseLedger = tallySuspense.trim() || "Suspense A/c";
      if (!docId || !bankLedger) {
        setExportPreview(null);
        return;
      }
      setPreviewLoading(true);
      setActionError("");
      try {
        const res = await fetch(
          `/api/export/tally?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              documentId: docId,
              company,
              enforceCompanyName,
              bankLedger,
              suspenseLedger,
              download: false,
              allowUnreviewed: true,
            }),
          },
        );
        const body = await res.json().catch(() => null);
        if (res.ok && body) {
          setExportPreview(body);
          const defaultGroup = body.masterOptions?.groups?.includes("Indirect Expenses")
            ? "Indirect Expenses"
            : body.masterOptions?.groups?.[0] || "Indirect Expenses";
          const nextGroups: Record<string, string> = {};
          for (const name of body.masterOptions?.names || []) {
            nextGroups[name] = defaultGroup;
          }
          setMasterGroups(nextGroups);
        } else {
          setExportPreview(null);
          if (body?.error) setActionError(body.error);
        }
      } finally {
        setPreviewLoading(false);
      }
    },
    [clientId, completedDocs, enforceCompanyName, selectedDocId, tallyBank, tallyCompany, tallySuspense, workspaceId],
  );

  useEffect(() => {
    if (open) {
      void loadExportPreview();
    }
  }, [open, loadExportPreview]);

  if (!open) return null;

  async function downloadMasterXml() {
    if (mastersExporting || !exportPreview?.masterOptions?.names?.length) return;
    const targetDoc = completedDocs.find((d: any) => d.id === selectedDocId) || completedDocs[0];
    if (!targetDoc) return;
    setMastersExporting(true);
    setActionError("");
    try {
      const masterSelections = exportPreview.masterOptions.names.slice(0, 100).map((name) => ({
        name,
        group: masterGroups[name] || exportPreview.masterOptions?.groups?.[0] || "Indirect Expenses",
      }));
      const res = await fetch(
        `/api/export/tally?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: targetDoc.id,
            company: tallyCompany.trim(),
            enforceCompanyName,
            bankLedger: tallyBank.trim(),
            suspenseLedger: tallySuspense.trim() || "Suspense A/c",
            confirmMasters: true,
            masterSelections,
          }),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Could not export Tally Ledger Masters XML.");
      }
      const xml = await res.text();
      const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "bankverto-tally-ledger-masters.xml";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Master XML download failed.");
    } finally {
      setMastersExporting(false);
    }
  }

  async function runTallyExport(format: "tally_xml" | "tally_xlsx") {
    if (tallyExporting) return;
    const targetDoc = completedDocs.find((d: any) => d.id === selectedDocId) || completedDocs[0];
    if (!targetDoc) {
      setActionError("Upload and complete a statement for this client before exporting to TallyPrime.");
      return;
    }
    const company = tallyCompany.trim();
    const bankLedger = tallyBank.trim();
    const suspenseLedger = tallySuspense.trim() || "Suspense A/c";
    if (!bankLedger) {
      setActionError("Complete Tally Setup (bank ledger) before exporting.");
      onNeedTallySetup();
      onClose();
      return;
    }
    setTallyExporting(format);
    setActionError("");
    try {
      const res = await fetch(
        `/api/export/tally?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: targetDoc.id,
            company,
            enforceCompanyName,
            bankLedger,
            suspenseLedger,
            format,
            download: true,
            allowUnreviewed: true,
          }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.exportId) {
        throw new Error(body.error || "Could not start TallyPrime export.");
      }
      const downloadUrl = `/api/export/jobs/${encodeURIComponent(body.exportId)}/download`;
      for (let attempt = 0; attempt < 20; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const check = await fetch(downloadUrl, { method: "GET", redirect: "manual", cache: "no-store" });
        if (check.status === 409) continue;
        if (check.type === "opaqueredirect" || check.status === 302 || check.ok) {
          window.location.assign(downloadUrl);
          onClose();
          return;
        }
        const errBody = await check.json().catch(() => ({}));
        throw new Error(errBody.error || "TallyPrime export failed.");
      }
      throw new Error("TallyPrime export is taking longer than expected. Check Exports shortly.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "TallyPrime export failed.");
    } finally {
      setTallyExporting(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="workspace-modal-backdrop"
    >
      <div className="ca-modal-card-wide">
        <h2 className="caldera-compact-heading ca-mb-10">
          Export
        </h2>
        <p className="ca-card-subtitle ca-mb-14">
          Choose statement &amp; format for FY {fy}-{String(fy + 1).slice(-2)}.
        </p>
        {completedDocs.length > 0 && (
          <label className="ca-field ca-field-mb">
            Statement to Export
            <select
              className="workspace-input"
              value={selectedDocId || completedDocs[0]?.id || ""}
              onChange={(e) => {
                setSelectedDocId(e.target.value);
                void loadExportPreview(e.target.value);
              }}
            >
              {completedDocs.map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.original_filename} ({d.page_count ?? "?"} pages)
                </option>
              ))}
            </select>
          </label>
        )}
        {previewLoading ? (
          <div className="status-banner ca-banner-mb">Checking Tally voucher readiness…</div>
        ) : exportPreview && (
          <div className="ca-stack-xs ca-banner-mb">
            <div className={`status-banner ca-helper-banner ${exportPreview.issueCount > 0 ? "warn" : "ok"}`}>
              <strong>{exportPreview.ready}</strong> of <strong>{exportPreview.count}</strong> vouchers ready for TallyPrime
              {exportPreview.issueCount > 0 ? ` · ${exportPreview.issueCount} ledger issue(s)` : " · All ledgers verified"}
            </div>
            {(exportPreview.unmappedCount ?? 0) > 0 && (
              <div className="status-banner warn ca-helper-banner-sm">
                <strong>{exportPreview.unmappedCount}</strong> transaction(s) have no category/counterparty ledger mapped (routing to {tallySuspense || "Suspense A/c"}).
                {exportPreview.unmappedLedgers && exportPreview.unmappedLedgers.length > 0 && (
                  <div className="ca-banner-mt">
                    Unmapped: {exportPreview.unmappedLedgers.slice(0, 6).map((u) => u.name).join(", ")}
                    {exportPreview.unmappedLedgers.length > 6 ? ` (+${exportPreview.unmappedLedgers.length - 6} more)` : ""}
                  </div>
                )}
              </div>
            )}
            {exportPreview.masterOptions && exportPreview.masterOptions.names.length > 0 && exportPreview.masterOptions.groups.length > 0 && (
              <div className="workspace-well ca-stack-xs ca-text-12">
                <strong>{exportPreview.masterOptions.names.length} ledger(s) missing from Chart of Accounts</strong>
                <div className="ca-masters-list ca-masters-list-sm">
                  {exportPreview.masterOptions.names.slice(0, 20).map((name) => (
                    <div key={name} className="ca-masters-row">
                      <span className="ca-masters-name">{name}</span>
                      <select
                        className="workspace-input ca-masters-select"
                        value={masterGroups[name] || exportPreview.masterOptions!.groups[0]}
                        onChange={(e) => setMasterGroups((prev) => ({ ...prev, [name]: e.target.value }))}
                      >
                        {exportPreview.masterOptions!.groups.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={mastersExporting}
                  onClick={() => void downloadMasterXml()}
                  className="capsule-btn capsule-outline ca-btn-compact"
                >
                  {mastersExporting ? "Generating Masters XML…" : "Export Companion Tally Ledger Masters (.xml)"}
                </button>
              </div>
            )}
          </div>
        )}
        {actionError && (
          <div className="status warn ca-banner-mb" role="alert">
            {actionError}
          </div>
        )}
        <div className="ca-card-stack-sm ca-mb-18">
          <button
            type="button"
            disabled={tallyExporting !== null}
            onClick={() => void runTallyExport("tally_xml")}
            className="capsule-btn capsule-primary"
          >
            {tallyExporting === "tally_xml" ? "Preparing TallyPrime XML…" : "Export TallyPrime XML (.xml)"}
          </button>
          <button
            type="button"
            disabled={tallyExporting !== null}
            onClick={() => void runTallyExport("tally_xlsx")}
            className="capsule-btn capsule-outline"
          >
            {tallyExporting === "tally_xlsx" ? "Preparing TallyPrime XLSX…" : "Export TallyPrime Excel (.xlsx)"}
          </button>
          <a
            href={`/api/export/xlsx?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`}
            className="capsule-btn capsule-outline"
          >
            Export Clean Excel (.xlsx)
          </a>
          <a
            href={`/api/ca/clients/${encodeURIComponent(clientId)}/query-sheet`}
            className="capsule-btn capsule-charcoal"
          >
            Download Client Query Sheet (.xlsx)
          </a>
        </div>
        <button ref={closeBtnRef} type="button" onClick={onClose} className="capsule-btn capsule-outline ca-btn-full">
          Close
        </button>
      </div>
    </div>
  );
});
