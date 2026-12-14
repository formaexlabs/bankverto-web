"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { formatCurrencyDecimal } from "@/lib/decimal-format";
import { TACTILE_SPRING } from "@/lib/motion";
import CrossAccountTransferBanner from "@/app/components/CrossAccountTransferBanner";
import { extractNarrationReferenceDetails } from "@/lib/universal-narration-parser";

export type PersonalLedgerRow = {
  id: string;
  transaction_date: string;
  raw_narration: string;
  humanized_description: string;
  humanized_source: string;
  merchant_name: string | null;
  category_id: string | null;
  category_name: string | null;
  account_name: string | null;
  direction: "debit" | "credit";
  amount: string;
  currency: string;
  running_balance: string | null;
  recurring: boolean;
  subscription: boolean;
};

type CategoryOption = { id: string; name: string; kind: string };

export default function PersonalLedgerClient({
  initialRows,
  categories,
  crossAccountCandidateCount = 0,
}: {
  initialRows: PersonalLedgerRow[];
  categories: CategoryOption[];
  crossAccountCandidateCount?: number;
}) {
  const [rows, setRows] = useState<PersonalLedgerRow[]>(initialRows);
  const [query, setQuery] = useState("");
  const [flowFilter, setFlowFilter] = useState<"all" | "debit" | "credit">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftDesc, setDraftDesc] = useState("");
  const [flashId, setFlashId] = useState<string | null>(null);
  const [propagateOffer, setPropagateOffer] = useState<{ merchantKey: string; description: string } | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (flowFilter !== "all" && r.direction !== flowFilter) return false;
      if (!q) return true;
      return (
        r.humanized_description.toLowerCase().includes(q) ||
        r.raw_narration.toLowerCase().includes(q) ||
        (r.category_name ?? "").toLowerCase().includes(q) ||
        (r.account_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, query, flowFilter]);

  async function saveDescription(row: PersonalLedgerRow) {
    const trimmed = draftDesc.trim();
    if (!trimmed || trimmed === row.humanized_description) {
      setEditingId(null);
      return;
    }
    const res = await fetch(`/api/transactions/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manual_description: trimmed }),
    });
    if (res.ok) {
      setRows((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? { ...item, humanized_description: trimmed, humanized_source: "manual_override" }
            : item,
        ),
      );
      setFlashId(row.id);
      setTimeout(() => setFlashId(null), 350);
      const key = (row.merchant_name || row.raw_narration.split(/[/|\s]/)[0] || "").trim();
      if (key.length >= 3) {
        setPropagateOffer({ merchantKey: key, description: trimmed });
      }
    }
    setEditingId(null);
  }

  async function updateCategory(row: PersonalLedgerRow, categoryId: string) {
    const cat = categories.find((c) => c.id === categoryId) ?? null;
    const res = await fetch(`/api/transactions/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category_id: categoryId || null }),
    });
    if (res.ok) {
      setRows((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? { ...item, category_id: categoryId || null, category_name: cat?.name ?? null }
            : item,
        ),
      );
      setFlashId(row.id);
      setTimeout(() => setFlashId(null), 350);
    }
  }

  async function applyPropagation() {
    if (!propagateOffer) return;
    const res = await fetch("/api/personal/transactions/propagate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(propagateOffer),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setStatusMsg(`Updated ${data.updated ?? 0} matching transactions.`);
    }
    setPropagateOffer(null);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {crossAccountCandidateCount > 0 && (
        <CrossAccountTransferBanner count={crossAccountCandidateCount} mode="personal" />
      )}
      <div
        className="workspace-card"
        style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}
      >
        <div>
          <span className="caldera-chip-lemon" style={{ marginBottom: 6 }}>
            Latest on Top · Click Any Description to Edit
          </span>
          <h1 className="caldera-compact-heading">Transactions</h1>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search description, narration, or account"
            className="workspace-input"
            style={{ width: 260 }}
          />
          <select
            value={flowFilter}
            onChange={(e) => setFlowFilter(e.target.value as "all" | "debit" | "credit")}
            className="workspace-input"
            style={{ width: 140 }}
          >
            <option value="all">All flows</option>
            <option value="debit">Debits only</option>
            <option value="credit">Credits only</option>
          </select>
          <a href="/api/export/csv" className="capsule-btn capsule-outline" style={{ height: 40, padding: "8px 16px", fontSize: 13 }}>
            CSV
          </a>
          <a href="/api/export/xlsx" className="capsule-btn capsule-primary" style={{ height: 40, padding: "8px 16px", fontSize: 13 }}>
            Excel (.xlsx)
          </a>
        </div>
      </div>

      {statusMsg && <div className="status-banner ok">{statusMsg}</div>}

      <div className="workspace-card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="workspace-ledger-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Description (Hover for Raw Narration)</th>
              <th>Category</th>
              <th>Account</th>
              <th style={{ textAlign: "right" }}>Debit / Credit</th>
              <th style={{ textAlign: "right" }}>Balance</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "var(--color-muted)" }}>
                  No transactions match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr key={row.id} className={flashId === row.id ? "workspace-ledger-row-flash" : undefined}>
                  <td className="tabular-nums" style={{ whiteSpace: "nowrap" }}>
                    {row.transaction_date}
                  </td>
                  <td style={{ minWidth: 300 }}>
                    {editingId === row.id ? (
                      <input
                        autoFocus
                        className="workspace-input"
                        value={draftDesc}
                        onChange={(e) => setDraftDesc(e.target.value)}
                        onBlur={() => void saveDescription(row)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void saveDescription(row);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                    ) : (
                      <div
                        title={`Raw narration: ${row.raw_narration}`}
                        onClick={() => {
                          setEditingId(row.id);
                          setDraftDesc(row.humanized_description);
                        }}
                        style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}
                      >
                        <span style={{ fontWeight: 500 }}>{row.humanized_description}</span>
                        {(() => {
                          const ref = extractNarrationReferenceDetails(row.raw_narration);
                          return ref.badge ? (
                            <span
                              style={{
                                padding: "2px 7px",
                                borderRadius: 6,
                                fontSize: 11,
                                fontVariantNumeric: "tabular-nums",
                                background: "rgba(40,35,31,0.06)",
                                color: "var(--color-ink-muted, #61594f)",
                              }}
                            >
                              {ref.badge}
                            </span>
                          ) : null;
                        })()}
                        {row.humanized_source === "manual_override" && (
                          <span className="workspace-pill lemon" title="Locked against AI overwrites">
                            Edited
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td>
                    <select
                      className="workspace-input"
                      style={{ padding: "5px 10px", fontSize: 13 }}
                      value={row.category_id ?? ""}
                      onChange={(e) => void updateCategory(row, e.target.value)}
                    >
                      <option value="">Uncategorized</option>
                      {categories
                        .filter((c) => c.kind === "transfer" || (c.kind === "expense" && row.direction === "debit") || (c.kind === "income" && row.direction === "credit"))
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td style={{ fontSize: 13, color: "var(--color-muted)" }}>{row.account_name ?? "Unassigned"}</td>
                  <td
                    className="tabular-nums"
                    style={{
                      textAlign: "right",
                      fontWeight: 700,
                      color: row.direction === "credit" ? "var(--color-verified)" : "var(--color-ink)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {row.direction === "credit" ? "+" : "-"}
                    {formatCurrencyDecimal(row.amount, row.currency)}
                  </td>
                  <td className="tabular-nums" style={{ textAlign: "right", whiteSpace: "nowrap", color: "var(--color-muted)" }}>
                    {row.running_balance ? formatCurrencyDecimal(row.running_balance, row.currency) : "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Bulk-Apply Toast Pill */}
      <AnimatePresence>
        {propagateOffer && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={TACTILE_SPRING}
            style={{
              position: "fixed",
              bottom: 24,
              right: 24,
              zIndex: 40,
              background: "var(--color-ink)",
              color: "var(--color-paper)",
              borderRadius: 800,
              padding: "10px 18px",
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <span style={{ fontSize: 13 }}>
              Apply &ldquo;{propagateOffer.description.slice(0, 36)}&rdquo; to matching <strong>{propagateOffer.merchantKey}</strong> rows?
            </span>
            <button
              type="button"
              onClick={() => void applyPropagation()}
              className="capsule-btn capsule-primary"
              style={{ height: 34, padding: "4px 14px", fontSize: 13 }}
            >
              Apply to All
            </button>
            <button
              type="button"
              onClick={() => setPropagateOffer(null)}
              style={{ background: "none", border: "none", color: "var(--color-paper)", cursor: "pointer", fontSize: 13 }}
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
