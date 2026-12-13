"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { formatCurrencyDecimal, sumDecimals } from "@/lib/decimal-format";
import { filterBankLedgers, readTallyLedgerFile, STANDARD_TALLY_GROUPS, type TallyLedger } from "@/lib/tally-ledgers";
import { MECHANICAL_EASE, STAMP_SPRING } from "@/lib/motion";
import ConfirmAction from "@/app/components/ConfirmAction";
import DeleteStatementButton from "@/app/components/DeleteStatementButton";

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
  const [deletingClient, setDeletingClient] = useState(false);
  const [deleteClientError, setDeleteClientError] = useState("");
  const [tallyDrawerOpen, setTallyDrawerOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [breakDateFilter, setBreakDateFilter] = useState<string | null>(null);
  const [rulePrompt, setRulePrompt] = useState<{ pattern: string; ledger: string } | null>(null);
  const [tallyCompany, setTallyCompany] = useState(data.tallyProfile?.company || "");
  const [enforceCompanyName, setEnforceCompanyName] = useState(Boolean(data.tallyProfile?.company));
  const [tallyBank, setTallyBank] = useState(data.tallyProfile?.bank_ledger || "");
  const [tallySuspense, setTallySuspense] = useState(data.tallyProfile?.suspense_ledger || "Suspense A/c");
  const [tallyLedgers, setTallyLedgers] = useState<TallyLedger[]>(() => data.tallyProfile?.ledgers || []);
  const [newLedgerName, setNewLedgerName] = useState("");
  const [newLedgerGroup, setNewLedgerGroup] = useState("Indirect Expenses");
  const [tallyStatus, setTallyStatus] = useState("");
  const [tallyError, setTallyError] = useState("");
  const [actionError, setActionError] = useState("");
  const [tallyExporting, setTallyExporting] = useState<"tally_xml" | "tally_xlsx" | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [voucherFilter, setVoucherFilter] = useState<"all" | "Payment" | "Receipt" | "Contra">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLedger, setBulkLedger] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [applyingAi, setApplyingAi] = useState(false);
  const completedDocs = useMemo<any[]>(
    () => (data.documents || []).filter((d: any) => d.status === "completed"),
    [data.documents],
  );
  const [selectedDocId, setSelectedDocId] = useState<string>(() => (data.documents || []).find((d: any) => d.status === "completed")?.id || "");
  const [exportPreview, setExportPreview] = useState<{ count: number; ready: number; issueCount: number; issues: Array<{ id: string; message: string }> } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const transactions = useMemo<any[]>(() => data.transactions || [], [data.transactions]);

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
    setActionError("");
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
      setData((prev: any) => ({
        ...prev,
        rules: [created.rule, ...(prev.rules || [])],
      }));
      await reloadFy(fy);
      setTallyStatus(`Saved rule "${pattern}" → "${ledger}" and applied to matching rows.`);
    } else {
      setActionError(created.error || "Could not save rule.");
    }
    setRulePrompt(null);
  }

  async function toggleRule(rule: any) {
    const res = await fetch(`/api/ca/rules?workspaceId=${encodeURIComponent(data.workspaceId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, enabled: !rule.enabled }),
    });
    if (res.ok) {
      setData((prev: any) => ({
        ...prev,
        rules: (prev.rules || []).map((r: any) => (r.id === rule.id ? { ...r, enabled: !rule.enabled } : r)),
      }));
    }
  }

  async function deleteRule(ruleId: string) {
    const res = await fetch(`/api/ca/rules?workspaceId=${encodeURIComponent(data.workspaceId)}&id=${encodeURIComponent(ruleId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setData((prev: any) => ({
        ...prev,
        rules: (prev.rules || []).filter((r: any) => r.id !== ruleId),
      }));
    }
  }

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
      setTallyLedgers(merged);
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
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setTallyLedgers(ledgers);
      setData((prev: any) => ({
        ...prev,
        tallyProfile: { company: tallyCompany.trim(), bank_ledger: tallyBank.trim(), suspense_ledger: tallySuspense.trim(), ledgers },
      }));
      setTallyStatus(`Saved Tally Masters profile (${ledgers.length} ledgers).`);
    } else {
      setTallyError(body.error || "Could not save Tally profile.");
    }
  }

  const aiMappableRows = useMemo(
    () => transactions.filter((t) => !t.ledger_account && t.suggested_ledger),
    [transactions],
  );

  async function applyAllAiSuggestions() {
    if (applyingAi || aiMappableRows.length === 0) return;
    setApplyingAi(true);
    setActionError("");
    try {
      const updates = await Promise.all(
        aiMappableRows.map(async (tx) => {
          const res = await fetch(`/api/ca/clients/${clientId}/override`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspaceId: data.workspaceId,
              transactionId: tx.id,
              ledger: tx.suggested_ledger,
              voucherType: tx.voucher_type,
            }),
          });
          return res.ok ? tx.id : null;
        }),
      );
      const okIds = new Set(updates.filter(Boolean));
      if (okIds.size > 0) {
        setData((prev: any) => ({
          ...prev,
          transactions: prev.transactions.map((row: any) =>
            okIds.has(row.id) ? { ...row, ledger_account: row.suggested_ledger } : row,
          ),
        }));
      }
    } finally {
      setApplyingAi(false);
    }
  }

  async function bulkAssignLedger() {
    const ledger = bulkLedger.trim();
    if (!ledger || selectedIds.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    setActionError("");
    try {
      const targets = transactions.filter((t) => selectedIds.includes(t.id));
      const results = await Promise.all(
        targets.map(async (tx) => {
          const res = await fetch(`/api/ca/clients/${clientId}/override`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspaceId: data.workspaceId,
              transactionId: tx.id,
              ledger,
              voucherType: tx.voucher_type,
            }),
          });
          return res.ok ? tx.id : null;
        }),
      );
      const okIds = new Set(results.filter(Boolean));
      setData((prev: any) => ({
        ...prev,
        transactions: prev.transactions.map((row: any) => (okIds.has(row.id) ? { ...row, ledger_account: ledger } : row)),
      }));
      setSelectedIds([]);
      setBulkLedger("");
    } finally {
      setBulkBusy(false);
    }
  }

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

  const ledgerStats = useMemo(() => {
    const credits = transactions.filter((t) => t.direction === "credit").map((t) => String(t.amount ?? "0"));
    const debits = transactions.filter((t) => t.direction !== "credit").map((t) => String(t.amount ?? "0"));
    const mapped = transactions.filter((t) => Boolean(t.ledger_account)).length;
    const pct = transactions.length ? Math.round((mapped / transactions.length) * 100) : 0;
    const currency = transactions[0]?.currency || "INR";
    return {
      totalCredits: formatCurrencyDecimal(sumDecimals(credits), currency),
      totalDebits: formatCurrencyDecimal(sumDecimals(debits), currency),
      mapped,
      pct,
    };
  }, [transactions]);

  async function deleteCurrentClient() {
    if (deletingClient) return false;
    setDeletingClient(true);
    setDeleteClientError("");
    try {
      const res = await fetch(`/api/ca/clients?workspaceId=${encodeURIComponent(data.workspaceId)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || "Could not delete client.");
      }
      if (body.pending) {
        setDeleteClientError("Client deletion is still finishing. Retry to remove any remaining files.");
        return false;
      }
      router.push(`/ca/clients?workspaceId=${encodeURIComponent(data.workspaceId)}`);
      router.refresh();
      return true;
    } catch (err) {
      setDeleteClientError(err instanceof Error ? err.message : "Could not delete client.");
      return false;
    } finally {
      setDeletingClient(false);
    }
  }

  async function reloadFy(nextFy: number) {
    setFy(nextFy);
    setSelectedIds([]);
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

  async function loadExportPreview(docIdOverride?: string) {
    const docId = docIdOverride || selectedDocId || completedDocs[0]?.id;
    const company = (tallyCompany || data.tallyProfile?.company || "").trim();
    const bankLedger = (tallyBank || data.tallyProfile?.bank_ledger || "").trim();
    const suspenseLedger = (tallySuspense || data.tallyProfile?.suspense_ledger || "Suspense A/c").trim();
    if (!docId || !bankLedger) {
      setExportPreview(null);
      return;
    }
    setPreviewLoading(true);
    setActionError("");
    try {
      const res = await fetch(
        `/api/export/tally?workspaceId=${encodeURIComponent(data.workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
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
      } else {
        setExportPreview(null);
        if (body?.error) setActionError(body.error);
      }
    } finally {
      setPreviewLoading(false);
    }
  }

  async function runTallyExport(format: "tally_xml" | "tally_xlsx") {
    if (tallyExporting) return;
    const targetDoc = completedDocs.find((d: any) => d.id === selectedDocId) || completedDocs[0];
    if (!targetDoc) {
      setActionError("Upload and complete a statement for this client before exporting to TallyPrime.");
      return;
    }
    const company = (tallyCompany || data.tallyProfile?.company || "").trim();
    const bankLedger = (tallyBank || data.tallyProfile?.bank_ledger || "").trim();
    const suspenseLedger = (tallySuspense || data.tallyProfile?.suspense_ledger || "Suspense A/c").trim();
    if (!bankLedger) {
      setActionError("Complete Tally Setup (bank ledger) before exporting.");
      setTallyDrawerOpen(true);
      setExportModalOpen(false);
      return;
    }
    setTallyExporting(format);
    setActionError("");
    try {
      const res = await fetch(
        `/api/export/tally?workspaceId=${encodeURIComponent(data.workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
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
      setTallyExporting(null);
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
      {/* Multi-Page CA Workspace Navigation */}
      <nav aria-label="CA client workspace sections" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Link href={`/ca/clients/${clientId}`} className="capsule-btn capsule-primary" style={{ height: 32, padding: "0 12px", fontSize: 12 }}>
          Overview &amp; Bank Accounts
        </Link>
        <Link href={`/ca/clients/${clientId}/tally-setup`} className="capsule-btn capsule-outline" style={{ height: 32, padding: "0 12px", fontSize: 12 }}>
          Tally Masters &amp; Rules
        </Link>
        <Link href={`/ca/clients/${clientId}/transactions`} className="capsule-btn capsule-outline" style={{ height: 32, padding: "0 12px", fontSize: 12 }}>
          Ledger Workbench
        </Link>
        <Link href={`/ca/clients/${clientId}/clarifications`} className="capsule-btn capsule-outline" style={{ height: 32, padding: "0 12px", fontSize: 12 }}>
          Suspense &amp; Queries
        </Link>
        <Link href={`/ca/clients/${clientId}/reconciliation`} className="capsule-btn capsule-outline" style={{ height: 32, padding: "0 12px", fontSize: 12 }}>
          Bills &amp; Reconciliation
        </Link>
        <Link href={`/ca/clients/${clientId}/exports`} className="capsule-btn capsule-outline" style={{ height: 32, padding: "0 12px", fontSize: 12 }}>
          Tally Export &amp; Audit
        </Link>
      </nav>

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
          <Link href={`/ca/upload?clientId=${encodeURIComponent(clientId)}`} className="capsule-btn capsule-outline">
            + Upload Statement
          </Link>
          <button type="button" onClick={() => setTallyDrawerOpen(true)} className="capsule-btn capsule-outline">
            Tally Setup ({tallyLedgers.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setExportModalOpen(true);
              void loadExportPreview();
            }}
            className="capsule-btn capsule-primary"
          >
            1-Click Export
          </button>
          <ConfirmAction
            label="Delete Client"
            title={`Delete ${data.client?.name || "this client"}?`}
            description="This permanently deletes this client, all of their bank statements, transactions, Tally profile, and exports. Monthly quota already used is not restored."
            confirmLabel="Delete client"
            className="capsule-btn capsule-outline"
            busy={deletingClient}
            error={deleteClientError}
            onConfirm={deleteCurrentClient}
          />
        </div>
      </div>

      {/* Live Tally & Reconciliation KPI Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
        <div className="workspace-card" style={{ padding: "14px 18px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>Tally Mapped</div>
          <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            {ledgerStats.pct}% <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-muted)" }}>({ledgerStats.mapped}/{transactions.length})</span>
          </div>
        </div>
        <div className="workspace-card" style={{ padding: "14px 18px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>Total Credits</div>
          <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, marginTop: 4, color: "var(--color-verified)" }}>
            {ledgerStats.totalCredits}
          </div>
        </div>
        <div className="workspace-card" style={{ padding: "14px 18px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>Total Debits</div>
          <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            {ledgerStats.totalDebits}
          </div>
        </div>
        <div className="workspace-card" style={{ padding: "14px 18px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>Statements &amp; Rules</div>
          <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            {completedDocs.length} <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-muted)" }}>docs · {(data.rules || []).length} rules</span>
          </div>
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
            const hasVerifiedAccounts = (data.coverage?.accounts || []).length > 0;
            const isMissing = !hasVerifiedAccounts || missingList.includes(ym) || (data.documents || []).length === 0;
            const hasBreak = (data.coverage?.bridges || []).some((b: any) => {
              if (b.matches !== false) return false;
              const dateRefs = [b.ym, b.month, b.from_month, b.to_month, b.period_end, b.next_period_start, b.previous_end, b.next_start]
                .filter((val): val is string => typeof val === "string" && val.length >= 7);
              return dateRefs.length === 0 || dateRefs.some((ref) => ref.slice(0, 7) === ym);
            });
            const state = !isMissing && hasBreak ? "red" : isMissing ? "grey" : "green";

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
                  title="Balance break detected between adjacent statements — click to filter"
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

        {(data.documents || []).length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12, paddingTop: 12, borderTop: "1px dotted rgba(7,6,7,0.16)" }}>
            {(data.documents || []).map((doc: any) => (
              <div key={doc.id} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Link
                  href={`/ca/documents/${doc.id}?workspaceId=${encodeURIComponent(data.workspaceId)}`}
                  className={`workspace-pill ${doc.status === "completed" ? "green" : "lemon"}`}
                  style={{ fontSize: 13, fontWeight: 700, padding: "6px 14px", textDecoration: "none" }}
                >
                  {doc.original_filename} ({doc.page_count ?? "?"}p · {doc.status})
                </Link>
                <DeleteStatementButton
                  documentId={doc.id}
                  filename={doc.original_filename}
                  workspaceId={data.workspaceId}
                  buttonClassName="workspace-pill red workspace-pill-btn"
                  onDeleted={async () => {
                    await reloadFy(fy);
                    router.refresh();
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Exception-First Ledger Tabs */}
      <div className="workspace-card" style={{ padding: 0, overflowX: "auto" }}>
        <div style={{ padding: "14px 20px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", borderBottom: "1.5px dotted rgba(7,6,7,0.2)" }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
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

          {tab !== "invoices" && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input
                type="search"
                className="workspace-input"
                style={{ width: 200, padding: "6px 12px", fontSize: 13 }}
                placeholder="Search narration or ledger…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <select
                className="workspace-input"
                style={{ width: 130, padding: "6px 10px", fontSize: 13 }}
                value={voucherFilter}
                onChange={(e) => setVoucherFilter(e.target.value as any)}
              >
                <option value="all">All Vouchers</option>
                <option value="Payment">Payment</option>
                <option value="Receipt">Receipt</option>
                <option value="Contra">Contra</option>
              </select>
              {aiMappableRows.length > 0 && (
                <button
                  type="button"
                  disabled={applyingAi}
                  onClick={() => void applyAllAiSuggestions()}
                  className="capsule-btn capsule-primary"
                  style={{ height: 34, padding: "4px 14px", fontSize: 12 }}
                >
                  {applyingAi ? "Applying AI…" : `Apply AI Ledgers (${aiMappableRows.length})`}
                </button>
              )}
            </div>
          )}
        </div>

        {rulePrompt && (
          <div style={{ padding: "10px 20px", background: "rgba(255, 196, 61, 0.16)", borderBottom: "1px solid rgba(7,6,7,0.12)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <span style={{ fontSize: 13 }}>
              Save as Client Rule: If narration contains <strong>{rulePrompt.pattern}</strong> → <strong>{rulePrompt.ledger}</strong>
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => void saveClientRule(rulePrompt.pattern, rulePrompt.ledger)} className="capsule-btn capsule-primary" style={{ height: 32, padding: "4px 12px", fontSize: 12 }}>
                Save &amp; Apply Rule
              </button>
              <button type="button" onClick={() => setRulePrompt(null)} className="capsule-btn capsule-outline" style={{ height: 32, padding: "4px 12px", fontSize: 12 }}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {selectedIds.length > 0 && tab !== "invoices" && (
          <div style={{ padding: "10px 20px", background: "rgba(96, 64, 240, 0.08)", borderBottom: "1px solid rgba(7,6,7,0.12)", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <strong style={{ fontSize: 13 }}>{selectedIds.length} selected</strong>
            <input
              list={`ledgers-${clientId}`}
              className="workspace-input"
              style={{ width: 220, padding: "5px 10px", fontSize: 13 }}
              placeholder="Assign Tally Ledger…"
              value={bulkLedger}
              onChange={(e) => setBulkLedger(e.target.value)}
            />
            <button type="button" disabled={bulkBusy || !bulkLedger.trim()} onClick={() => void bulkAssignLedger()} className="capsule-btn capsule-primary" style={{ height: 32, padding: "4px 14px", fontSize: 12 }}>
              {bulkBusy ? "Updating…" : "Assign to Selected"}
            </button>
            <button type="button" onClick={() => setSelectedIds([])} className="capsule-btn capsule-outline" style={{ height: 32, padding: "4px 12px", fontSize: 12 }}>
              Clear
            </button>
          </div>
        )}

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
                <th style={{ width: 32 }}>
                  <input
                    type="checkbox"
                    aria-label="Select all visible rows"
                    checked={filteredTx.length > 0 && filteredTx.every((t) => selectedIds.includes(t.id))}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedIds(filteredTx.map((t) => t.id));
                      else setSelectedIds([]);
                    }}
                  />
                </th>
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
                  <td colSpan={7} style={{ textAlign: "center", padding: 32, color: "var(--color-muted)" }}>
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
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${tx.humanized_description}`}
                        checked={selectedIds.includes(tx.id)}
                        onChange={(e) => {
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, tx.id] : prev.filter((id) => id !== tx.id),
                          );
                        }}
                      />
                    </td>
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
                        key={`${tx.id}-${tx.ledger_account ?? ""}`}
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

      {/* Tally Setup & Rules Drawer */}
      {tallyDrawerOpen && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(7,6,7,0.45)", display: "flex", justifyContent: "flex-end", padding: 16, zIndex: 60 }}>
          <div className="caldera-panel-cream" style={{ maxWidth: 500, width: "100%", padding: 28, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 className="caldera-compact-heading">Tally Setup &amp; Rules</h2>
              <button type="button" className="capsule-btn capsule-outline" onClick={() => setTallyDrawerOpen(false)}>
                Close
              </button>
            </div>
            {tallyStatus && <div className="status-banner ok">{tallyStatus}</div>}
            {tallyError && <div className="status warn" role="alert">{tallyError}</div>}
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Tally Company Name (optional metadata)
              <input className="workspace-input" style={{ marginTop: 6 }} value={tallyCompany} onChange={(e) => setTallyCompany(e.target.value)} placeholder="e.g. Sharma Logistics Pvt Ltd" />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--color-muted)" }}>
              <input type="checkbox" checked={enforceCompanyName} onChange={(e) => setEnforceCompanyName(e.target.checked)} />
              Enforce exact Tally Company Name match during XML import
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Primary Bank Ledger
              <input className="workspace-input" style={{ marginTop: 6 }} list="ca-bank-ledgers" value={tallyBank} onChange={(e) => setTallyBank(e.target.value)} placeholder="e.g. HDFC Bank - 0423" />
              <datalist id="ca-bank-ledgers">
                {filterBankLedgers(tallyLedgers).map((l) => (
                  <option key={l.name} value={l.name}>{l.group || "Bank Accounts"}</option>
                ))}
              </datalist>
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Default Suspense Ledger
              <input className="workspace-input" style={{ marginTop: 6 }} value={tallySuspense} onChange={(e) => setTallySuspense(e.target.value)} />
            </label>

            <div style={{ padding: 14, borderRadius: 14, background: "rgba(7,6,7,0.04)", display: "flex", flexDirection: "column", gap: 10 }}>
              <strong style={{ fontSize: 13 }}>Import Tally Chart of Accounts (.xml or .xlsx)</strong>
              <input
                type="file"
                accept=".xml,.xlsx"
                onChange={(e) => void importTallyMastersFile(e.target.files?.[0] || null)}
                style={{ fontSize: 12 }}
              />
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  className="workspace-input"
                  style={{ flex: 1, padding: "6px 10px", fontSize: 13 }}
                  placeholder="Add ledger manually…"
                  value={newLedgerName}
                  onChange={(e) => setNewLedgerName(e.target.value)}
                />
                <select
                  className="workspace-input"
                  style={{ width: 150, padding: "6px 10px", fontSize: 13 }}
                  value={newLedgerGroup}
                  onChange={(e) => setNewLedgerGroup(e.target.value)}
                >
                  {STANDARD_TALLY_GROUPS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <button type="button" onClick={addCustomLedger} className="capsule-btn capsule-outline" style={{ height: 34, padding: "4px 12px", fontSize: 12 }}>
                  Add
                </button>
              </div>
              <p style={{ fontSize: 12, color: "var(--color-muted)", margin: 0 }}>
                Loaded Ledgers: <strong>{tallyLedgers.length}</strong> (powers autocomplete &amp; strict Tally validation)
              </p>
            </div>

            <button type="button" onClick={() => void saveTallyProfile()} className="capsule-btn capsule-primary">
              Save Tally Masters Profile
            </button>

            <div style={{ borderTop: "1.5px dotted rgba(7,6,7,0.2)", paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              <strong style={{ fontSize: 13 }}>Active Client Rules ({(data.rules || []).length})</strong>
              {(data.rules || []).length === 0 ? (
                <p style={{ fontSize: 12, color: "var(--color-muted)", margin: 0 }}>
                  Edit any Tally Ledger in the table to create a reusable auto-mapping rule.
                </p>
              ) : (
                (data.rules || []).map((rule: any) => (
                  <div key={rule.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 10, background: "#fff", border: "1px solid rgba(7,6,7,0.12)", fontSize: 12 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis" }}>{rule.pattern}</div>
                      <div style={{ color: "var(--color-muted)" }}>→ {rule.ledger_account || rule.merchant_name || "Rule"}</div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                      <button type="button" onClick={() => void toggleRule(rule)} className="capsule-btn capsule-outline" style={{ height: 28, padding: "2px 10px", fontSize: 11 }}>
                        {rule.enabled ? "Enabled" : "Paused"}
                      </button>
                      <button type="button" onClick={() => void deleteRule(rule.id)} className="capsule-btn capsule-outline" style={{ height: 28, padding: "2px 10px", fontSize: 11, color: "#b42318" }}>
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 1-Click Export Modal */}
      {exportModalOpen && (
        <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(7,6,7,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 60 }}>
          <div className="caldera-panel-cream" style={{ maxWidth: 500, width: "100%", padding: 32 }}>
            <h2 className="caldera-compact-heading" style={{ marginBottom: 10 }}>
              1-Click Export
            </h2>
            <p style={{ fontSize: 14, color: "var(--color-muted)", marginBottom: 14 }}>
              Choose statement &amp; format for FY {fy}-{String(fy + 1).slice(-2)}.
            </p>
            {completedDocs.length > 0 && (
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 12 }}>
                Statement to Export
                <select
                  className="workspace-input"
                  style={{ marginTop: 6 }}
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
              <div className="status-banner" style={{ marginBottom: 12 }}>Checking Tally voucher readiness…</div>
            ) : exportPreview && (
              <div className={`status-banner ${exportPreview.issueCount > 0 ? "warn" : "ok"}`} style={{ marginBottom: 12, fontSize: 13 }}>
                <strong>{exportPreview.ready}</strong> of <strong>{exportPreview.count}</strong> vouchers ready for TallyPrime
                {exportPreview.issueCount > 0 ? ` · ${exportPreview.issueCount} ledger mismatch(es) with Chart of Accounts` : " · All ledgers verified"}
              </div>
            )}
            {actionError && (
              <div className="status warn" role="alert" style={{ marginBottom: 12 }}>
                {actionError}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}>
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
