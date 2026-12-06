"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { formatCurrencyDecimal } from "@/lib/decimal-format";
import { MECHANICAL_EASE, STAMP_SPRING } from "@/lib/motion";

const FY_MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

export default function CAClientWorkspaceClient({
  clientId,
  initialData,
}: {
  clientId: string;
  initialData: any;
}) {
  const router = useRouter();
  const [data, setData] = useState<any>(initialData);
  const [fy, setFy] = useState<number>(initialData.fyStart ?? 2025);
  const [tab, setTab] = useState<"needs_review" | "all" | "flagged" | "invoices">("needs_review");
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftDesc, setDraftDesc] = useState("");
  const [flashId, setFlashId] = useState<string | null>(null);
  const [copiedReminder, setCopiedReminder] = useState(false);
  const [tallyDrawerOpen, setTallyDrawerOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [breakDateFilter, setBreakDateFilter] = useState<string | null>(null);
  const [rulePrompt, setRulePrompt] = useState<{ pattern: string; ledger: string } | null>(null);
  const [tallyCompany, setTallyCompany] = useState(data.tallyProfile?.company || "");
  const [tallyBank, setTallyBank] = useState(data.tallyProfile?.bank_ledger || "Bank Account");
  const [tallySuspense, setTallySuspense] = useState(data.tallyProfile?.suspense_ledger || "Suspense A/c");
  const [tallyStatus, setTallyStatus] = useState("");
  const [actionError, setActionError] = useState("");
  const [tallyExporting, setTallyExporting] = useState(false);

  const transactions = useMemo<any[]>(() => data.transactions || [], [data.transactions]);
  const tallyLedgers: Array<{ name: string; group?: string }> = data.tallyProfile?.ledgers || [];

  async function saveTallyOverride(tx: any, ledger: string | null, voucherType: string | null) {
    const res = await fetch(`/api/ca/clients/${clientId}/override`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: data.workspaceId,
        transactionId: tx.id,
        ledger,
        voucherType,
      }),
    });
    if (res.ok) {
      setData((prev: any) => ({
        ...prev,
        transactions: prev.transactions.map((row: any) =>
          row.id === tx.id
            ? {
                ...row,
                ledger_account: ledger ?? row.ledger_account,
                voucher_type: voucherType ?? row.voucher_type,
              }
            : row,
        ),
      }));
      setFlashId(tx.id);
      setTimeout(() => setFlashId(null), 350);
    }
  }

  async function saveClientRule(pattern: string, ledger: string) {
    const res = await fetch(`/api/ca/rules?workspaceId=${encodeURIComponent(data.workspaceId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `${pattern} -> ${ledger}`,
        pattern,
        ledgerAccount: ledger,
      }),
    });
    const created = await res.json().catch(() => ({}));
    if (res.ok && created.rule?.id) {
      await fetch(`/api/ca/rules?workspaceId=${encodeURIComponent(data.workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "apply", id: created.rule.id }),
      });
      setTallyStatus(`Saved rule "${pattern}" -> "${ledger}".`);
    }
    setRulePrompt(null);
  }

  async function saveTallyProfile() {
    if (!tallyCompany.trim() || !tallyBank.trim() || !tallySuspense.trim()) return;
    const ledgers = tallyLedgers.length
      ? tallyLedgers
      : [{ name: tallyBank.trim(), group: "Bank Accounts" }, { name: tallySuspense.trim(), group: "Suspense A/c" }];
    const res = await fetch(`/api/ca/tally-profile?workspaceId=${encodeURIComponent(data.workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company: tallyCompany.trim(),
        bankLedger: tallyBank.trim(),
        suspenseLedger: tallySuspense.trim(),
        ledgers,
      }),
    });
    setTallyStatus(res.ok ? "Tally Masters profile saved." : "Could not save Tally profile.");
  }

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (breakDateFilter && !String(t.transaction_date).startsWith(breakDateFilter)) return false;
      if (tab === "flagged") return Boolean(t.ca_flagged_for_query);
      if (tab === "needs_review") return Boolean(t.review_required) || !t.ledger_account;
      return true;
    });
  }, [transactions, tab, breakDateFilter]);

  async function reloadFy(nextFy: number) {
    setFy(nextFy);
    const res = await fetch(`/api/ca/clients/${clientId}/workspace?fy=${nextFy}&workspaceId=${encodeURIComponent(data.workspaceId)}`, {
      cache: "no-store",
    });
    if (res.ok) setData(await res.json());
  }

  async function toggleFlagQuery(tx: any) {
    const nextFlag = !tx.ca_flagged_for_query;
    setActionError("");
    const res = await fetch(`/api/transactions/${tx.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ca_flagged_for_query: nextFlag }),
    });
    if (res.ok) {
      setData((prev: any) => ({
        ...prev,
        transactions: prev.transactions.map((row: any) =>
          row.id === tx.id ? { ...row, ca_flagged_for_query: nextFlag } : row,
        ),
      }));
      if (selectedTx?.id === tx.id) {
        setSelectedTx((prev: any) => (prev ? { ...prev, ca_flagged_for_query: nextFlag } : prev));
      }
    } else {
      const err = await res.json().catch(() => ({}));
      setActionError(err.error || "Could not update query flag.");
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "q" && selectedTx && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        void toggleFlagQuery(selectedTx);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  async function saveDescription(tx: any) {
    const trimmed = draftDesc.trim();
    if (!trimmed || trimmed === tx.humanized_description) {
      setEditingId(null);
      return;
    }
    setActionError("");
    const res = await fetch(`/api/transactions/${tx.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manual_description: trimmed }),
    });
    if (res.ok) {
      const payload = await res.json().catch(() => ({}));
      const updated = payload?.transaction ?? {};
      setData((prev: any) => ({
        ...prev,
        transactions: prev.transactions.map((row: any) =>
          row.id === tx.id
            ? {
                ...row,
                ...updated,
                manual_description: updated.manual_description ?? trimmed,
                humanized_description: updated.manual_description ?? updated.humanized_description ?? trimmed,
                humanized_source: updated.humanized_source ?? "manual_override",
              }
            : row,
        ),
      }));
      setFlashId(tx.id);
      setTimeout(() => setFlashId(null), 350);
    } else {
      const err = await res.json().catch(() => ({}));
      setActionError(err.error || "Could not save description.");
    }
    setEditingId(null);
  }

  async function runTallyExport() {
    if (tallyExporting) return;
    const completedDoc = (data.documents || []).find((d: any) => d.status === "completed");
    if (!completedDoc) {
      setActionError("Upload and complete a statement for this client before exporting to TallyPrime.");
      return;
    }
    const company = (tallyCompany || data.tallyProfile?.company || "").trim();
    const bankLedger = (tallyBank || data.tallyProfile?.bank_ledger || "").trim();
    const suspenseLedger = (tallySuspense || data.tallyProfile?.suspense_ledger || "Suspense A/c").trim();
    if (!company || !bankLedger) {
      setActionError("Complete Tally Setup (company name and bank ledger) before exporting.");
      setTallyDrawerOpen(true);
      setExportModalOpen(false);
      return;
    }
    setTallyExporting(true);
    setActionError("");
    try {
      const res = await fetch(
        `/api/export/tally?workspaceId=${encodeURIComponent(data.workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: completedDoc.id,
            company,
            bankLedger,
            suspenseLedger,
            format: "tally_xlsx",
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
          setExportModalOpen(false);
          return;
        }
        const errBody = await check.json().catch(() => ({}));
        throw new Error(errBody.error || "TallyPrime export failed.");
      }
      throw new Error("TallyPrime export is taking longer than expected. Check Exports shortly.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "TallyPrime export failed.");
    } finally {
      setTallyExporting(false);
    }
  }

  function copyWhatsAppReminder(missingMonths: string[]) {
    const text = `Hi ${data.client.name}, for FY ${fy}-${String(fy + 1).slice(-2)} accounting, please share bank statements for: ${missingMonths.length ? missingMonths.join(", ") : "pending months"}.`;
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedReminder(true);
    setTimeout(() => setCopiedReminder(false), 1800);
  }

  const missingList = (data.coverage?.accounts?.[0]?.missingMonths as string[] | undefined) ?? [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Header Controls */}
      <div
        className="workspace-card"
        style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <select
            className="workspace-input"
            style={{ width: 220, fontWeight: 700 }}
            value={clientId}
            onChange={(e) => router.push(`/ca/clients/${e.target.value}`)}
          >
            {(data.clients || []).map((c: { id: string; name: string }) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            className="workspace-input"
            style={{ width: 160, fontWeight: 600 }}
            value={fy}
            onChange={(e) => void reloadFy(Number(e.target.value))}
          >
            <option value={2025}>FY 2025-26</option>
            <option value={2026}>FY 2026-27</option>
          </select>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" onClick={() => setTallyDrawerOpen(true)} className="capsule-btn capsule-outline">
            Tally Setup
          </button>
          <button type="button" onClick={() => setExportModalOpen(true)} className="capsule-btn capsule-primary">
            1-Click Export
          </button>
        </div>
      </div>

      {/* 12-Month Apr–Mar FY Coverage Strip */}
      <div className="workspace-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
          <div>
            <strong style={{ fontSize: 15 }}>12-Month FY Coverage Strip (Apr–Mar)</strong>
            <span style={{ fontSize: 13, color: "var(--color-muted)", marginLeft: 10 }}>
              Green = Verified · Red = Balance Break · Grey = Missing Month
            </span>
          </div>
          <button
            type="button"
            onClick={() => copyWhatsAppReminder(missingList)}
            className="capsule-btn"
            style={{
              height: 36,
              padding: "6px 16px",
              fontSize: 13,
              background: copiedReminder ? "var(--color-verified)" : "var(--color-ink)",
              color: "var(--color-paper)",
            }}
          >
            <AnimatePresence mode="wait">
              <motion.span key={copiedReminder ? "copied" : "copy"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {copiedReminder ? "Copied Missing Months ✓" : "Copy WhatsApp Reminder"}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 8 }}>
          {FY_MONTHS.map((label, idx) => {
            const monthNum = ((3 + idx) % 12) + 1;
            const yearNum = idx < 9 ? fy : fy + 1;
            const ym = `${yearNum}-${String(monthNum).padStart(2, "0")}`;
            const isMissing = missingList.includes(ym) || (data.documents || []).length === 0;
            const hasBreak = (data.coverage?.bridges || []).some((b: any) => b.matches === false);
            const state = hasBreak && idx === 0 ? "red" : isMissing ? "grey" : "green";

            if (state === "grey") {
              return (
                <Link
                  key={ym}
                  href={`/ca/upload?clientId=${encodeURIComponent(clientId)}&month=${ym}`}
                  className="workspace-pill grey"
                  style={{ justifyContent: "center", padding: "8px 4px" }}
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
                  onClick={() => setBreakDateFilter((cur) => (cur === ym ? null : ym))}
                  className="workspace-pill red"
                  style={{ justifyContent: "center", padding: "8px 4px", border: "none", cursor: "pointer" }}
                  title="Balance break detected — click to filter"
                >
                  {label}
                </button>
              );
            }
            return (
              <span key={ym} className="workspace-pill green" style={{ justifyContent: "center", padding: "8px 4px" }}>
                {label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Exception-First Ledger Tabs */}
      <div className="workspace-card" style={{ padding: 0, overflowX: "auto" }}>
        <div style={{ padding: "14px 20px", display: "flex", gap: 8, flexWrap: "wrap", borderBottom: "1.5px dotted rgba(7,6,7,0.2)" }}>
          {(
            [
              ["needs_review", `Needs Review`],
              ["all", `All (${transactions.length})`],
              ["flagged", `Flagged (${transactions.filter((t) => t.ca_flagged_for_query).length})`],
              ["invoices", `Invoices (${(data.invoices || []).length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="capsule-btn"
              style={{
                height: 36,
                padding: "4px 16px",
                fontSize: 13,
                background: tab === id ? "var(--color-violet)" : "var(--color-canvas)",
                color: tab === id ? "var(--color-paper)" : "var(--color-ink)",
              }}
            >
              {label}
            </button>
          ))}
          {breakDateFilter && (
            <button type="button" onClick={() => setBreakDateFilter(null)} className="workspace-pill red" style={{ border: "none", cursor: "pointer" }}>
              Break Filter: {breakDateFilter} ×
            </button>
          )}
        </div>

        {tab === "invoices" ? (
          <div style={{ padding: 20 }}>
            {(data.invoices || []).length === 0 ? (
              <p style={{ margin: 0, color: "var(--color-muted)" }}>No client sales/purchase/GSTR-2B invoices uploaded yet.</p>
            ) : (
              <table className="workspace-ledger-table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Counterparty</th>
                    <th>Date</th>
                    <th>Due Date</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.invoices || []).map((inv: any) => (
                    <tr key={inv.id}>
                      <td><strong>{inv.invoice_number}</strong></td>
                      <td>{inv.counterparty}</td>
                      <td className="tabular-nums">{inv.invoice_date}</td>
                      <td className="tabular-nums">{inv.due_date ?? "—"}</td>
                      <td className="tabular-nums" style={{ textAlign: "right", fontWeight: 700 }}>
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
                <th>Date</th>
                <th>Description (Click to Edit · Q to Flag)</th>
                <th>Tally Ledger</th>
                <th>Voucher</th>
                <th style={{ textAlign: "right" }}>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredTx.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "var(--color-muted)" }}>
                    No rows in this view.
                  </td>
                </tr>
              ) : (
                filteredTx.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => setSelectedTx(tx)}
                    className={flashId === tx.id ? "workspace-ledger-row-flash" : undefined}
                    style={{ cursor: "pointer" }}
                  >
                    <td className="tabular-nums" style={{ whiteSpace: "nowrap" }}>
                      {tx.transaction_date}
                    </td>
                    <td style={{ minWidth: 280 }} onClick={(e) => e.stopPropagation()}>
                      {editingId === tx.id ? (
                        <input
                          autoFocus
                          className="workspace-input"
                          value={draftDesc}
                          onChange={(e) => setDraftDesc(e.target.value)}
                          onBlur={() => void saveDescription(tx)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void saveDescription(tx);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                        />
                      ) : (
                        <div
                          onClick={() => {
                            setEditingId(tx.id);
                            setDraftDesc(tx.humanized_description);
                          }}
                          title={`Raw narration: ${tx.raw_narration}`}
                        >
                          <span>{tx.humanized_description}</span>
                          {tx.humanized_source === "manual_override" && (
                            <span className="workspace-pill lemon" style={{ marginLeft: 8 }}>
                              Locked
                            </span>
                          )}
                          {Array.isArray(tx.compliance_tags) && tx.compliance_tags.length > 0 && (
                            <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap", marginLeft: 8 }}>
                              {tx.compliance_tags.map((tag: string) => (
                                <span key={tag} className="workspace-pill red" style={{ fontSize: 11, padding: "2px 8px" }}>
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
                        list={`ledgers-${clientId}`}
                        className="workspace-input"
                        style={{ padding: "5px 10px", fontSize: 13, minWidth: 160 }}
                        defaultValue={tx.ledger_account || ""}
                        placeholder={tx.suggested_ledger ? `AI: ${tx.suggested_ledger}` : "Select Tally Ledger"}
                        title={tx.tally_primary_group ? `Tally Group: ${tx.tally_primary_group}` : undefined}
                        onBlur={(e) => {
                          const val = e.target.value.trim();
                          if (val && val !== tx.ledger_account) {
                            void saveTallyOverride(tx, val, tx.voucher_type);
                            const pattern = (tx.raw_narration || "").split(/[/|\s]/)[0];
                            if (pattern.length >= 3) setRulePrompt({ pattern, ledger: val });
                          }
                        }}
                      />
                      {!tx.ledger_account && tx.suggested_ledger && (
                        <button
                          type="button"
                          onClick={() => void saveTallyOverride(tx, tx.suggested_ledger, tx.voucher_type)}
                          className="workspace-pill"
                          style={{ marginTop: 4, fontSize: 11, padding: "2px 8px", border: "1px solid rgba(7,6,7,0.18)", cursor: "pointer", background: "var(--color-canvas)" }}
                          title={tx.tally_primary_group ? `Accept AI suggestion (${tx.tally_primary_group})` : "Accept AI ledger suggestion"}
                        >
                          Use {tx.suggested_ledger}
                        </button>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        className="workspace-input"
                        style={{ padding: "5px 8px", fontSize: 13 }}
                        value={tx.voucher_type}
                        onChange={(e) => void saveTallyOverride(tx, tx.ledger_account, e.target.value)}
                      >
                        <option value="Payment">Payment</option>
                        <option value="Receipt">Receipt</option>
                        <option value="Contra">Contra</option>
                      </select>
                    </td>
                    <td
                      className="tabular-nums"
                      style={{
                        textAlign: "right",
                        fontWeight: 700,
                        color: tx.direction === "credit" ? "var(--color-verified)" : "var(--color-ink)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {tx.direction === "credit" ? "+" : "-"}
                      {formatCurrencyDecimal(String(tx.amount), tx.currency || "INR")}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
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
                ))
              )}
            </tbody>
          </table>
        )}

        <datalist id={`ledgers-${clientId}`}>
          {tallyLedgers.map((l) => (
            <option key={l.name} value={l.name} />
          ))}
        </datalist>
      </div>

      {/* Split-Screen PDF Evidence Drawer */}
      <AnimatePresence>
        {selectedTx && (
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.26, ease: MECHANICAL_EASE }}
            aria-label="PDF Evidence Drawer"
            style={{
              position: "fixed",
              top: 16,
              right: 16,
              bottom: 16,
              width: "min(440px, calc(100vw - 32px))",
              background: "var(--color-panel)",
              borderRadius: 24,
              border: "1.5px solid var(--color-ink)",
              padding: 24,
              zIndex: 55,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 16,
              overflowY: "auto",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <strong className="display-font" style={{ fontSize: 26 }}>
                  Source Statement Proof
                </strong>
                <button type="button" onClick={() => setSelectedTx(null)} className="capsule-btn capsule-outline" style={{ height: 34, padding: "4px 12px" }}>
                  Close
                </button>
              </div>

              {selectedTx.source_deleted_at ? (
                <div className="status-banner" style={{ marginBottom: 14 }}>
                  Raw PDF purged post-extraction (Zero Raw Files Retained). Source page {selectedTx.source_page ?? "—"}, row {selectedTx.source_row ?? "—"} verified.
                </div>
              ) : selectedTx.source_bbox ? (
                <img
                  src={`/api/documents/${selectedTx.document_id}/source-crop?transactionId=${selectedTx.id}&workspaceId=${encodeURIComponent(data.workspaceId)}`}
                  alt="Statement source snippet"
                  style={{ width: "100%", borderRadius: 12, border: "1.5px dotted var(--color-ink)", marginBottom: 14 }}
                />
              ) : (
                <div className="status-banner warn" style={{ marginBottom: 14 }}>
                  Page {selectedTx.source_page ?? "—"}, Row {selectedTx.source_row ?? "—"} · {selectedTx.document_filename}
                </div>
              )}

              <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
                Immutable Raw Narration
              </div>
              <p style={{ background: "#ffffff", padding: 12, borderRadius: 12, fontSize: 13, fontFamily: "monospace" }}>
                {selectedTx.raw_narration}
              </p>

              <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
                Humanized Description
              </div>
              <p style={{ fontSize: 14, fontWeight: 600 }}>{selectedTx.humanized_description}</p>
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" onClick={() => void toggleFlagQuery(selectedTx)} className="capsule-btn capsule-primary" style={{ flex: 1 }}>
                {selectedTx.ca_flagged_for_query ? "Unflag Query (Q)" : "Flag for Client Query (Q)"}
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Tally Setup Drawer */}
      {tallyDrawerOpen && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(7,6,7,0.45)", display: "flex", justifyContent: "flex-end", padding: 16, zIndex: 60 }}>
          <div className="caldera-panel-cream" style={{ maxWidth: 460, width: "100%", padding: 28, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 className="caldera-compact-heading">Tally Setup</h2>
              <button type="button" className="capsule-btn capsule-outline" onClick={() => setTallyDrawerOpen(false)}>
                Close
              </button>
            </div>
            {tallyStatus && <div className="status-banner ok">{tallyStatus}</div>}
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Tally Company Name
              <input className="workspace-input" style={{ marginTop: 6 }} value={tallyCompany} onChange={(e) => setTallyCompany(e.target.value)} placeholder="e.g. Sharma Logistics Pvt Ltd" />
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Primary Bank Ledger
              <input className="workspace-input" style={{ marginTop: 6 }} value={tallyBank} onChange={(e) => setTallyBank(e.target.value)} />
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Default Suspense Ledger
              <input className="workspace-input" style={{ marginTop: 6 }} value={tallySuspense} onChange={(e) => setTallySuspense(e.target.value)} />
            </label>
            <button type="button" onClick={() => void saveTallyProfile()} className="capsule-btn capsule-primary">
              Save Tally Masters Profile
            </button>
            <p style={{ fontSize: 13, color: "var(--color-muted)", margin: 0 }}>
              Imported Ledgers: <strong>{tallyLedgers.length}</strong> · Active Rules: <strong>{(data.rules || []).length}</strong>
            </p>
            {rulePrompt && (
              <div className="status-banner warn" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span>
                  Save as Client Rule: If narration contains <strong>{rulePrompt.pattern}</strong> → <strong>{rulePrompt.ledger}</strong>
                </span>
                <button type="button" onClick={() => void saveClientRule(rulePrompt.pattern, rulePrompt.ledger)} className="capsule-btn capsule-primary" style={{ height: 34, fontSize: 12 }}>
                  Save &amp; Apply Rule
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 1-Click Export Modal */}
      {exportModalOpen && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(7,6,7,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 60 }}>
          <div className="caldera-panel-cream" style={{ maxWidth: 480, width: "100%", padding: 32 }}>
            <h2 className="caldera-compact-heading" style={{ marginBottom: 10 }}>
              1-Click Export
            </h2>
            <p style={{ fontSize: 14, color: "var(--color-muted)", marginBottom: 18 }}>
              Choose your client-scoped export format for FY {fy}-{String(fy + 1).slice(-2)}.
            </p>
            {actionError && (
              <div className="status warn" role="alert" style={{ marginBottom: 12 }}>
                {actionError}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}>
              <button
                type="button"
                disabled={tallyExporting}
                onClick={() => void runTallyExport()}
                className="capsule-btn capsule-primary"
              >
                {tallyExporting ? "Preparing TallyPrime XLSX…" : "Export TallyPrime XLSX"}
              </button>
              <a
                href={`/api/export/xlsx?workspaceId=${encodeURIComponent(data.workspaceId)}&clientId=${encodeURIComponent(clientId)}`}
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
            <button type="button" onClick={() => setExportModalOpen(false)} className="capsule-btn capsule-outline" style={{ width: "100%" }}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
