"use client";
import { useCallback, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatCurrencyDecimal, sumDecimals } from "@/lib/decimal-format";
import { type TallyLedger } from "@/lib/tally-ledgers";
import ConfirmAction from "@/app/components/ConfirmAction";
import {
  CAClientEvidenceDrawer,
  CAClientExportModal,
  CAClientFyStrip,
  CAClientKpiStrip,
  CAClientLedgerSection,
  CAClientTallyDrawer,
} from "./CAClientWorkspaceParts";

export default function CAClientWorkspaceClient({
  clientId,
  initialData,
}: {
  clientId: string;
  initialData: any;
}) {
  const router = useRouter();
  const [, startRefreshTransition] = useTransition();
  const [data, setData] = useState<any>(initialData);
  const [fy, setFy] = useState<number>(initialData.fyStart ?? 2025);
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [deletingClient, setDeletingClient] = useState(false);
  const [deleteClientError, setDeleteClientError] = useState("");
  const [tallyDrawerOpen, setTallyDrawerOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [breakDateFilter, setBreakDateFilter] = useState<string | null>(null);
  const [tallyCompany, setTallyCompany] = useState(data.tallyProfile?.company || "");
  const [enforceCompanyName, setEnforceCompanyName] = useState(Boolean(data.tallyProfile?.company));
  const [tallyBank, setTallyBank] = useState(data.tallyProfile?.bank_ledger || "");
  const [tallySuspense, setTallySuspense] = useState(data.tallyProfile?.suspense_ledger || "Suspense A/c");
  const [tallyLedgers, setTallyLedgers] = useState<TallyLedger[]>(() => data.tallyProfile?.ledgers || []);
  const [tallyStatus, setTallyStatus] = useState("");
  const [actionError, setActionError] = useState("");
  const [applyingAi, setApplyingAi] = useState(false);

  const completedDocs = useMemo<any[]>(
    () => (data.documents || []).filter((d: any) => d.status === "completed"),
    [data.documents],
  );
  const transactions = useMemo<any[]>(() => data.transactions || [], [data.transactions]);
  const aiMappableRows = useMemo(
    () => transactions.filter((t) => !t.ledger_account && t.suggested_ledger),
    [transactions],
  );

  const hasMappedBankLedger = useMemo(() => {
    if ((tallyBank || data.tallyProfile?.bank_ledger || "").trim()) return true;
    if (Array.isArray(data.bankAccounts) && data.bankAccounts.some((acc: any) => typeof acc?.tally_ledger_name === "string" && acc.tally_ledger_name.trim().length > 0)) {
      return true;
    }
    return false;
  }, [data.bankAccounts, data.tallyProfile?.bank_ledger, tallyBank]);

  const ledgerStats = useMemo(() => {
    // Whole-year totals come from SQL aggregates, not from whichever rows are loaded.
    const sql = data.ledger;
    if (sql && typeof sql.total === "number" && Array.isArray(sql.by_currency)) {
      const main = [...sql.by_currency].sort((a: any, b: any) => Number(b.count) - Number(a.count))[0];
      const currency = main?.currency || "INR";
      return {
        totalCredits: formatCurrencyDecimal(String(main?.credits ?? "0"), currency),
        totalDebits: formatCurrencyDecimal(String(main?.debits ?? "0"), currency),
        mapped: Number(sql.mapped) || 0,
        pct: sql.total ? Math.round((Number(sql.mapped) / sql.total) * 100) : 0,
      };
    }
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
  }, [transactions, data.ledger]);

  const [loadingMore, setLoadingMore] = useState<string | null>(null);
  const loadMore = useCallback(
    async (section: "transactions" | "rules" | "invoices") => {
      if (loadingMore) return;
      setLoadingMore(section);
      setActionError("");
      try {
        const nextPage = ((data.pages?.[section] as number) || 1) + 1;
        const res = await fetch(
          `/api/ca/clients/${clientId}/workspace?section=${section}&page=${nextPage}&fy=${fy}&workspaceId=${encodeURIComponent(data.workspaceId)}`,
          { cache: "no-store" },
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !Array.isArray(body.items) || body.workspaceId !== data.workspaceId) throw new Error(body?.error || "Could not load more records.");
        setData((prev: any) => {
          const seen = new Set((prev[section] || []).map((row: any) => row.id));
          return {
            ...prev,
            [section]: [...(prev[section] || []), ...body.items.filter((row: any) => !seen.has(row.id))],
            pages: { ...(prev.pages || {}), [section]: nextPage },
            counts: { ...(prev.counts || {}), [section]: body.total },
          };
        });
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Could not load more records.");
      } finally {
        setLoadingMore(null);
      }
    },
    [clientId, data.pages, data.workspaceId, fy, loadingMore],
  );

  const reloadFy = useCallback(
    async (nextFy: number) => {
      setFy(nextFy);
      const res = await fetch(
        `/api/ca/clients/${clientId}/workspace?fy=${nextFy}&workspaceId=${encodeURIComponent(data.workspaceId)}`,
        { cache: "no-store" },
      );
      if (res.ok) setData(await res.json());
    },
    [clientId, data.workspaceId],
  );

  const saveTallyOverride = useCallback(
    async (tx: any, ledger: string | null, voucherType: string | null) => {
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
    },
    [clientId, data.workspaceId],
  );

  const saveClientRule = useCallback(
    async (pattern: string, ledger: string) => {
      setActionError("");
      const res = await fetch(
        `/api/ca/rules?workspaceId=${encodeURIComponent(data.workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: `${pattern} -> ${ledger}`,
            pattern,
            ledgerAccount: ledger,
          }),
        },
      );
      const created = await res.json().catch(() => ({}));
      if (res.ok && created.rule?.id) {
        setData((prev: any) => ({
          ...prev,
          rules: [created.rule, ...(prev.rules || [])],
        }));
        await reloadFy(fy);
        setTallyStatus(`Saved rule "${pattern}" → "${ledger}" and applied to ${created.swept ?? 0} matching rows.`);
      } else {
        setActionError(created.error || "Could not save rule.");
      }
    },
    [clientId, data.workspaceId, fy, reloadFy],
  );

  const toggleRule = useCallback(
    async (rule: any) => {
      const res = await fetch(
        `/api/ca/rules?workspaceId=${encodeURIComponent(data.workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: rule.id, enabled: !rule.enabled }),
        },
      );
      if (res.ok) {
        setData((prev: any) => ({
          ...prev,
          rules: (prev.rules || []).map((r: any) => (r.id === rule.id ? { ...r, enabled: !rule.enabled } : r)),
        }));
        if (!rule.enabled) {
          await reloadFy(fy);
        }
      }
    },
    [clientId, data.workspaceId, fy, reloadFy],
  );

  const deleteRule = useCallback(
    async (ruleId: string) => {
      const res = await fetch(
        `/api/ca/rules?workspaceId=${encodeURIComponent(data.workspaceId)}&id=${encodeURIComponent(ruleId)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setData((prev: any) => ({
          ...prev,
          rules: (prev.rules || []).filter((r: any) => r.id !== ruleId),
        }));
      }
    },
    [data.workspaceId],
  );

  const applyAllAiSuggestions = useCallback(async () => {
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
  }, [aiMappableRows, applyingAi, clientId, data.workspaceId]);

  const bulkAssignLedger = useCallback(
    async (selectedIds: string[], ledger: string) => {
      setActionError("");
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
      return okIds.size > 0;
    },
    [clientId, data.workspaceId, transactions],
  );

  const toggleFlagQuery = useCallback(async (tx: any) => {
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
      setSelectedTx((prev: any) => (prev?.id === tx.id ? { ...prev, ca_flagged_for_query: nextFlag } : prev));
    } else {
      const err = await res.json().catch(() => ({}));
      setActionError(err.error || "Could not update query flag.");
    }
  }, []);

  const saveDescription = useCallback(async (tx: any, nextDesc: string) => {
    const trimmed = nextDesc.trim();
    if (!trimmed || trimmed === tx.humanized_description) return;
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
  }, []);

  const handleToggleBreakMonth = useCallback((ym: string) => {
    setBreakDateFilter((cur) => (cur === ym ? null : ym));
  }, []);

  const handleStatementDeleted = useCallback(async () => {
    await reloadFy(fy);
    startRefreshTransition(() => {
      router.refresh();
    });
  }, [fy, reloadFy, router]);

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
      if (!res.ok) throw new Error(body.error || "Could not delete client.");
      if (body.pending) {
        setDeleteClientError("Client deletion is still finishing. Retry to remove any remaining files.");
        return false;
      }
      router.push(`/ca/clients?workspaceId=${encodeURIComponent(data.workspaceId)}`);
      startRefreshTransition(() => {
        router.refresh();
      });
      return true;
    } catch (err) {
      setDeleteClientError(err instanceof Error ? err.message : "Could not delete client.");
      return false;
    } finally {
      setDeletingClient(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <nav aria-label="CA client workspace sections" className="ca-subnav-tabs">
        <Link href={`/ca/clients/${clientId}`} className="capsule-btn capsule-primary capsule-sm">
          Overview &amp; Bank Accounts
        </Link>
        <Link href={`/ca/clients/${clientId}/tally-setup`} className="capsule-btn capsule-outline capsule-sm">
          Tally Masters &amp; Rules
        </Link>
        <Link href={`/ca/clients/${clientId}/transactions`} className="capsule-btn capsule-outline capsule-sm">
          Ledger Workbench
        </Link>
        <Link href={`/ca/clients/${clientId}/clarifications`} className="capsule-btn capsule-outline capsule-sm">
          Suspense &amp; Queries
        </Link>
        <Link href={`/ca/clients/${clientId}/reconciliation`} className="capsule-btn capsule-outline capsule-sm">
          Bills &amp; Reconciliation
        </Link>
        <Link href={`/ca/clients/${clientId}/exports`} className="capsule-btn capsule-outline capsule-sm">
          Tally Export &amp; Audit
        </Link>
      </nav>

      <div
        className="workspace-card"
        style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <select
            className="workspace-input"
            style={{ width: "min(220px, 100%)", fontWeight: 700 }}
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
            style={{ width: "min(160px, 100%)", fontWeight: 600 }}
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
            onClick={() => setExportModalOpen(true)}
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

      {!hasMappedBankLedger && (
        <div
          className="status-banner warn"
          role="status"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}
        >
          <span>No Tally bank ledger is mapped for this client yet. Configure a bank ledger before exporting TallyPrime XML.</span>
          <Link href={`/ca/clients/${clientId}/tally-setup`} className="capsule-btn capsule-outline capsule-sm">
            Open Tally Setup
          </Link>
        </div>
      )}

      {actionError && <div className="status warn" role="alert">{actionError}</div>}

      <CAClientKpiStrip
        pct={ledgerStats.pct}
        mapped={ledgerStats.mapped}
        totalTx={typeof data.counts?.transactions === "number" ? data.counts.transactions : transactions.length}
        totalCredits={ledgerStats.totalCredits}
        totalDebits={ledgerStats.totalDebits}
        completedDocsCount={completedDocs.length}
        rulesCount={typeof data.counts?.rules === "number" ? data.counts.rules : (data.rules || []).length}
      />

      <CAClientFyStrip
        clientId={clientId}
        clientName={data.client.name}
        workspaceId={data.workspaceId}
        fy={fy}
        documents={data.documents || []}
        coverage={data.coverage}
        onToggleBreakMonth={handleToggleBreakMonth}
        onStatementDeleted={handleStatementDeleted}
      />

      {([
        ["transactions", "transactions", transactions.length],
        ["rules", "rules", (data.rules || []).length],
        ["invoices", "invoices", (data.invoices || []).length],
      ] as const).map(([section, label, loaded]) => {
        const total = data.counts?.[section];
        if (typeof total !== "number" || loaded >= total) return null;
        return (
          <div key={section} className="status" role="status" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <span>Showing {loaded.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} {label}{section === "transactions" ? " this financial year" : ""}. Search and filters apply to the loaded rows.</span>
            <button type="button" className="capsule-btn capsule-outline capsule-sm" disabled={loadingMore !== null} onClick={() => void loadMore(section)}>
              {loadingMore === section ? "Loading…" : `Load more ${label}`}
            </button>
          </div>
        );
      })}

      <CAClientLedgerSection
        clientId={clientId}
        transactions={transactions}
        invoices={data.invoices || []}
        totalTransactions={typeof data.counts?.transactions === "number" ? data.counts.transactions : null}
        totalInvoices={typeof data.counts?.invoices === "number" ? data.counts.invoices : null}
        tallyLedgers={tallyLedgers}
        breakDateFilter={breakDateFilter}
        clearBreakDateFilter={() => setBreakDateFilter(null)}
        flashId={flashId}
        aiMappableCount={aiMappableRows.length}
        applyingAi={applyingAi}
        onApplyAllAiSuggestions={applyAllAiSuggestions}
        onSelectTx={setSelectedTx}
        onSaveDescription={saveDescription}
        onSaveTallyOverride={saveTallyOverride}
        onSaveClientRule={saveClientRule}
        onBulkAssignLedger={bulkAssignLedger}
      />

      <CAClientEvidenceDrawer
        selectedTx={selectedTx}
        workspaceId={data.workspaceId}
        onClose={() => setSelectedTx(null)}
        onToggleFlag={toggleFlagQuery}
      />

      <CAClientTallyDrawer
        open={tallyDrawerOpen}
        workspaceId={data.workspaceId}
        clientId={clientId}
        tallyCompany={tallyCompany}
        setTallyCompany={setTallyCompany}
        enforceCompanyName={enforceCompanyName}
        setEnforceCompanyName={setEnforceCompanyName}
        tallyBank={tallyBank}
        setTallyBank={setTallyBank}
        tallySuspense={tallySuspense}
        setTallySuspense={setTallySuspense}
        tallyLedgers={tallyLedgers}
        setTallyLedgers={setTallyLedgers}
        rules={data.rules || []}
        tallyStatus={tallyStatus}
        setTallyStatus={setTallyStatus}
        onProfileSaved={(tallyProfile) => setData((prev: any) => ({ ...prev, tallyProfile }))}
        onToggleRule={toggleRule}
        onDeleteRule={deleteRule}
        onClose={() => setTallyDrawerOpen(false)}
      />

      <CAClientExportModal
        open={exportModalOpen}
        fy={fy}
        workspaceId={data.workspaceId}
        clientId={clientId}
        completedDocs={completedDocs}
        tallyCompany={tallyCompany || data.tallyProfile?.company || ""}
        enforceCompanyName={enforceCompanyName}
        tallyBank={tallyBank || data.tallyProfile?.bank_ledger || ""}
        tallySuspense={tallySuspense || data.tallyProfile?.suspense_ledger || "Suspense A/c"}
        onNeedTallySetup={() => setTallyDrawerOpen(true)}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
}
