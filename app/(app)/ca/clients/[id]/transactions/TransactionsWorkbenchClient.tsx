"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { filterCategorizationLedgers, type TallyLedger } from "@/lib/tally-ledgers";
import { literalRuleMatch } from "@/lib/rule-preview";
import { buildSplitPreset, type SplitPresetKind } from "@/lib/accounting";
import { formatCurrencyDecimal } from "@/lib/decimal-format";
import { billingDestination } from "@/lib/upgrade-routing";

export default function TransactionsWorkbenchClient({
  workspaceId,
  clientId,
  initialTransactions,
  ledgers,
  bankAccounts,
  canSplitVouchers,
  canContraPair,
  caRole,
}: {
  workspaceId: string;
  clientId: string;
  initialTransactions: any[];
  ledgers: TallyLedger[];
  bankAccounts: any[];
  canSplitVouchers: boolean;
  canContraPair: boolean;
  caRole: "partner" | "staff";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rows, setRows] = useState<any[]>(initialTransactions);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "unreviewed" | "categorized" | "approved" | "exported" | "contra">("all");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 100;
  const [splitTx, setSplitTx] = useState<any | null>(null);
  const [splitLines, setSplitLines] = useState<Array<{ label: string; amount: string; ledger_account: string; dr_cr: "Dr" | "Cr" }>>([]);
  const splitCloseRef = useRef<HTMLButtonElement>(null);
  const splitRestoreRef = useRef<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!splitTx) return;
    if (!splitRestoreRef.current) {
      splitRestoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    requestAnimationFrame(() => splitCloseRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setSplitTx(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [splitTx]);

  useEffect(() => {
    if (!splitTx && splitRestoreRef.current) {
      const target = splitRestoreRef.current;
      splitRestoreRef.current = null;
      if (target.isConnected) requestAnimationFrame(() => target.focus());
    }
  }, [splitTx]);

  const categorizationLedgers = useMemo(() => filterCategorizationLedgers(ledgers), [ledgers]);
  const bankAccMap = useMemo(() => new Map(bankAccounts.map((a) => [a.id, a])), [bankAccounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter === "contra" && r.voucher_type !== "Contra") return false;
      if (statusFilter !== "all" && statusFilter !== "contra" && (r.review_status || "unreviewed") !== statusFilter) return false;
      if (q) {
        const hay = `${r.raw_narration || ""} ${r.humanized_description || ""} ${r.ledger_account || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = useMemo(
    () => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filtered, safePage],
  );

  async function saveLedger(tx: any, ledgerAccount: string) {
    setError("");
    const nextLedger = ledgerAccount.trim() || null;
    const prevRows = rows;
    // Optimistic update for instantaneous CA workbench feedback
    setRows((prev) =>
      prev.map((r) =>
        r.id === tx.id
          ? { ...r, ledger_account: nextLedger, review_status: nextLedger ? "categorized" : "unreviewed", category_review_required: false }
          : r,
      ),
    );
    const res = await fetch(`/api/ca/clients/${clientId}/override`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transactionId: tx.id,
        ledgerAccount: nextLedger,
        voucherTypeOverride: tx.voucher_type || null,
      }),
    });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      setRows(prevRows);
      setError(b.error || "Could not update ledger.");
      return;
    }
    startTransition(() => {
      router.refresh();
    });
  }

  async function runContraPairing() {
    if (busy || isPending) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/ca/clients/${clientId}/contra-pair?workspaceId=${encodeURIComponent(workspaceId)}`, {
        method: "POST",
      });
      const b = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(b.error || "Could not run Contra pairing.");
      setMessage(`Auto-paired ${b.pairedCount ?? 0} cross-bank Contra transfer(s). Updating…`);
      startTransition(() => {
        router.refresh();
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Contra pairing failed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveRuleFromRow(tx: any) {
    if (busy || isPending) return;
    const ledger = (tx.ledger_account || "").trim();
    const pattern = (tx.raw_narration || tx.transaction_label || tx.humanized_description || "").trim().slice(0, 80);
    if (!ledger || pattern.length < 3) {
      setError("Assign a Tally ledger first (and ensure narration has at least 3 characters) before saving a rule.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/ca/rules?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: pattern.slice(0, 40), pattern, ledgerAccount: ledger }),
      });
      const b = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(b.error || "Could not create rule.");
      let localSwept = 0;
      setRows((prev) =>
        prev.map((r) => {
          const isTarget = (!r.ledger_account || r.review_status === "unreviewed") && literalRuleMatch(String(r.raw_narration || ""), pattern);
          if (isTarget) {
            localSwept++;
            return { ...r, ledger_account: ledger, review_status: "categorized" };
          }
          return r;
        }),
      );
      setMessage(`Rule saved and swept ${Math.max(b.swept ?? 0, localSwept)} unreviewed/Suspense row(s).`);
      startTransition(() => {
        router.refresh();
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save rule.");
    } finally {
      setBusy(false);
    }
  }

  function openSplitDrawer(tx: any) {
    setSplitTx(tx);
    setSplitLines([
      {
        label: tx.humanized_description || "Line 1",
        amount: String(tx.amount),
        ledger_account: tx.ledger_account || "",
        dr_cr: tx.direction === "debit" ? "Dr" : "Cr",
      },
    ]);
  }

  function applyPreset(preset: SplitPresetKind) {
    if (!splitTx) return;
    setSplitLines(buildSplitPreset(preset, String(splitTx.amount)));
  }

  async function saveSplitLines() {
    if (!splitTx) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/ca/clients/${clientId}/split-voucher?workspaceId=${encodeURIComponent(workspaceId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId: splitTx.id, allocations: splitLines }),
      });
      const b = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(b.error || "Could not save split voucher lines.");
      setMessage("Saved split voucher allocations.");
      setSplitTx(null);
      startTransition(() => {
        router.refresh();
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save splits.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", flex: "1 1 min(320px, 100%)", minWidth: 0 }}>
          <input
            className="workspace-input"
            style={{ flex: "1 1 200px", minWidth: 0 }}
            placeholder="Search narration, party, or ledger…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          />
          <select className="workspace-input" style={{ width: "min(170px, 100%)" }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as any); setPage(0); }}>
            <option value="all">All ({rows.length})</option>
            <option value="unreviewed">Unreviewed</option>
            <option value="categorized">Categorized</option>
            <option value="approved">Approved</option>
            <option value="exported">Exported</option>
            <option value="contra">Contra Paired</option>
          </select>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {canContraPair ? (
            <button type="button" onClick={() => void runContraPairing()} disabled={busy || isPending} className="capsule-btn capsule-outline">
              {busy || isPending ? "Updating…" : "Run Cross-Bank Contra Pairing"}
            </button>
          ) : (
            <Link href={billingDestination("ca", workspaceId, "plans")} className="capsule-btn capsule-outline">
              Unlock Contra Pairing (Pro)
            </Link>
          )}
        </div>
      </div>

      {message && <div className="status-banner ok">{message}</div>}
      {error && <div className="status warn" role="alert">{error}</div>}

      <datalist id="workbench-ledgers">
        {categorizationLedgers.map((l) => (
          <option key={l.name} value={l.name}>{l.group || ""}</option>
        ))}
      </datalist>

      <div className="workspace-card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="mobile-card-table" style={{ width: "100%" }}>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Bank Account</th>
              <th scope="col">Narration</th>
              <th scope="col" className="numeric" style={{ textAlign: "right" }}>Amount</th>
              <th scope="col">Voucher</th>
              <th scope="col">Tally Ledger</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((tx) => {
              const bankAcc = tx.bank_account_id ? bankAccMap.get(tx.bank_account_id) : null;
              return (
                <tr key={tx.id}>
                  <td data-label="Date" className="tabular-nums" style={{ whiteSpace: "nowrap" }}>{tx.transaction_date}</td>
                  <td data-label="Bank Account" style={{ fontSize: 12 }}>{bankAcc ? bankAcc.bank_name : "Unmapped"}</td>
                  <td data-label="Narration" style={{ maxWidth: 320 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                      <span>{tx.transaction_label || tx.humanized_description}</span>
                      {tx.category_review_required && (
                        <span className="pill-tag" style={{ fontSize: 11, fontWeight: 500 }}>
                          Needs review
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--color-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {tx.raw_narration}
                    </div>
                  </td>
                  <td data-label="Amount" className="numeric tabular-nums" style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {tx.direction === "debit" ? "-" : "+"}{formatCurrencyDecimal(tx.amount, tx.currency || "INR")}
                  </td>
                  <td data-label="Voucher">
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
                      <span className="pill-tag">{tx.voucher_type}</span>
                      {tx.is_contra_secondary && <span className="pill-tag">Paired Leg</span>}
                    </div>
                  </td>
                  <td data-label="Tally Ledger">
                    <input
                      className="workspace-input"
                      style={{ minWidth: 160, padding: "4px 8px", fontSize: 13 }}
                      list="workbench-ledgers"
                      defaultValue={tx.ledger_account || ""}
                      placeholder={tx.suggested_ledger || "Select ledger…"}
                      disabled={Boolean(tx.exported_at) && caRole !== "partner"}
                      onBlur={(e) => {
                        if (e.target.value !== (tx.ledger_account || "")) {
                          void saveLedger(tx, e.target.value);
                        }
                      }}
                    />
                  </td>
                  <td data-label="Status">
                    <span className="pill-tag">{tx.exported_at ? "exported" : tx.review_status || "unreviewed"}</span>
                  </td>
                  <td data-label="Actions">
                    <div className="row-actions">
                      {canSplitVouchers ? (
                        <button type="button" onClick={() => openSplitDrawer(tx)} className="capsule-btn capsule-outline" style={{ height: 28, fontSize: 12 }}>
                          Split / GST
                        </button>
                      ) : (
                        <Link href={billingDestination("ca", workspaceId, "plans")} style={{ fontSize: 12, textDecoration: "underline" }}>
                          Pro Split
                        </Link>
                      )}
                      {tx.ledger_account && (
                        <button type="button" onClick={() => void saveRuleFromRow(tx)} disabled={busy || isPending} className="capsule-btn capsule-outline" style={{ height: 28, fontSize: 12 }}>
                          {busy || isPending ? "Saving…" : "Save Rule"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length > PAGE_SIZE && (
          <div className="pagination" style={{ padding: "12px 16px", borderTop: "1px dotted rgba(7,6,7,0.16)" }}>
            <span className="tabular-nums">
              Showing {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length} rows
            </span>
            <div>
              <button type="button" className="capsule-btn capsule-outline" style={{ height: 32, padding: "4px 12px", fontSize: 12 }} disabled={safePage <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                Previous
              </button>
              <button type="button" className="capsule-btn capsule-outline" style={{ height: 32, padding: "4px 12px", fontSize: 12 }} disabled={safePage >= totalPages - 1} onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}>
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {splitTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Split Voucher"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSplitTx(null);
          }}
          style={{ position: "fixed", inset: 0, background: "rgba(40,35,31,0.4)", display: "flex", justifyContent: "flex-end", zIndex: 60, padding: 16 }}
        >
          <div className="caldera-panel-cream" style={{ maxWidth: 520, width: "100%", padding: 24, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <h2 className="caldera-compact-heading" style={{ margin: 0 }}>Split Voucher / GST / TDS</h2>
              <button ref={splitCloseRef} type="button" className="capsule-btn capsule-outline" onClick={() => setSplitTx(null)}>Close</button>
            </div>
            <p className="tabular-nums" style={{ margin: 0, fontSize: 13, color: "var(--color-muted)" }}>
              {splitTx.transaction_date} · {splitTx.direction.toUpperCase()} INR {splitTx.amount}
            </p>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" onClick={() => applyPreset("bank_charges_gst")} className="capsule-btn capsule-outline" style={{ height: 30, fontSize: 12 }}>
                Bank Charges + GST (18%)
              </button>
              <button type="button" onClick={() => applyPreset("receipt_tds")} className="capsule-btn capsule-outline" style={{ height: 30, fontSize: 12 }}>
                Receipt with TDS (10%)
              </button>
              <button type="button" onClick={() => applyPreset("loan_emi")} className="capsule-btn capsule-outline" style={{ height: 30, fontSize: 12 }}>
                Loan EMI Split
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {splitLines.map((line, idx) => (
                <div key={idx} className="ca-split-line-row">
                  <input
                    className="workspace-input"
                    placeholder="Label"
                    value={line.label}
                    onChange={(e) => setSplitLines((prev) => prev.map((l, i) => (i === idx ? { ...l, label: e.target.value } : l)))}
                  />
                  <input
                    className="workspace-input"
                    list="workbench-ledgers"
                    placeholder="Tally Ledger"
                    value={line.ledger_account}
                    onChange={(e) => setSplitLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ledger_account: e.target.value } : l)))}
                  />
                  <input
                    className="workspace-input"
                    placeholder="Amount"
                    value={line.amount}
                    onChange={(e) => setSplitLines((prev) => prev.map((l, i) => (i === idx ? { ...l, amount: e.target.value } : l)))}
                  />
                  <select
                    className="workspace-input"
                    value={line.dr_cr}
                    onChange={(e) => setSplitLines((prev) => prev.map((l, i) => (i === idx ? { ...l, dr_cr: e.target.value as "Dr" | "Cr" } : l)))}
                  >
                    <option value="Dr">Dr</option>
                    <option value="Cr">Cr</option>
                  </select>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setSplitLines((prev) => [...prev, { label: "", amount: "", ledger_account: "", dr_cr: splitTx.direction === "debit" ? "Dr" : "Cr" }])}
                className="capsule-btn capsule-outline"
                style={{ alignSelf: "flex-start", height: 30, fontSize: 12 }}
              >
                + Add Line
              </button>
            </div>
            <button type="button" onClick={() => void saveSplitLines()} disabled={busy || isPending} className="capsule-btn capsule-primary">
              {busy || isPending ? "Saving…" : "Save Split Lines"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
