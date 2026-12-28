"use client";
import { useMemo, useState } from "react";
import { filterBankLedgers, readTallyLedgerFile, STANDARD_TALLY_GROUPS, type TallyLedger } from "@/lib/tally-ledgers";
import { literalRuleMatch } from "@/lib/rule-preview";

export default function TallySetupClient({
  workspaceId,
  clientId,
  initialProfile,
  initialRules,
  transactions,
}: {
  workspaceId: string;
  clientId: string;
  initialProfile: any;
  initialRules: any[];
  transactions: any[];
}) {
  const [tab, setTab] = useState<"coa" | "rules" | "defaults">("coa");
  const [ledgers, setLedgers] = useState<TallyLedger[]>(() => initialProfile?.ledgers || []);
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [ledgerPage, setLedgerPage] = useState(0);
  const LEDGER_PAGE_SIZE = 100;
  const [newLedgerName, setNewLedgerName] = useState("");
  const [newLedgerGroup, setNewLedgerGroup] = useState<string>("Indirect Expenses");

  const [company, setCompany] = useState<string>(initialProfile?.company || "");
  const [enforceCompanyName, setEnforceCompanyName] = useState<boolean>(Boolean(initialProfile?.enforce_company_name));
  const [bankLedger, setBankLedger] = useState<string>(initialProfile?.bank_ledger || "");
  const [suspenseLedger, setSuspenseLedger] = useState<string>(initialProfile?.suspense_ledger || "Suspense A/c");

  const [rules, setRules] = useState<any[]>(initialRules);
  const [rulePattern, setRulePattern] = useState("");
  const [ruleLedger, setRuleLedger] = useState("");
  const [ruleName, setRuleName] = useState("");

  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const availableGroups = useMemo(() => {
    const s = new Set<string>();
    for (const l of ledgers) if (l.group) s.add(l.group);
    return [...s].sort((a, b) => a.localeCompare(b));
  }, [ledgers]);

  const filteredLedgers = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return ledgers.filter((l) => {
      if (groupFilter !== "all" && (l.group || "") !== groupFilter) return false;
      if (q && !l.name.toLowerCase().includes(q) && !(l.group || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ledgers, groupFilter, ledgerSearch]);

  const totalLedgerPages = Math.max(1, Math.ceil(filteredLedgers.length / LEDGER_PAGE_SIZE));
  const safeLedgerPage = Math.min(ledgerPage, totalLedgerPages - 1);
  const pagedLedgers = useMemo(
    () => filteredLedgers.slice(safeLedgerPage * LEDGER_PAGE_SIZE, (safeLedgerPage + 1) * LEDGER_PAGE_SIZE),
    [filteredLedgers, safeLedgerPage],
  );

  const liveMatchCount = useMemo(() => {
    if (rulePattern.trim().length < 3) return 0;
    return transactions.filter((t) => literalRuleMatch(String(t.raw_narration || t.merchant_raw || ""), rulePattern.trim())).length;
  }, [rulePattern, transactions]);

  async function handleFileImport(file: File | null) {
    if (!file) return;
    setError("");
    setStatus("");
    try {
      const parsed = await readTallyLedgerFile(file);
      setLedgers(parsed);
      setStatus(`Parsed ${parsed.length} ledgers with Tally group metadata from ${file.name}. Click "Save Tally Masters Profile" to persist.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read Chart of Accounts file.");
    }
  }

  function addManualLedger() {
    const name = newLedgerName.trim();
    if (!name) return;
    if (ledgers.some((l) => l.name.toLowerCase() === name.toLowerCase())) {
      setError(`Ledger "${name}" already exists in Chart of Accounts.`);
      return;
    }
    setError("");
    setLedgers((prev) => [...prev, { name, group: newLedgerGroup }]);
    setNewLedgerName("");
  }

  async function saveProfile() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch(`/api/ca/tally-profile?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: company.trim(),
          enforceCompanyName,
          bankLedger: bankLedger.trim(),
          suspenseLedger: suspenseLedger.trim() || "Suspense A/c",
          ledgers,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not save Tally profile.");
      setStatus(`Saved Chart of Accounts (${ledgers.length} ledgers) and defaults.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  async function createRule() {
    if (rulePattern.trim().length < 3 || !ruleLedger.trim()) {
      setError("Enter at least 3 pattern characters and a target Tally ledger.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch(`/api/ca/rules?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ruleName.trim() || rulePattern.trim().slice(0, 40),
          pattern: rulePattern.trim(),
          ledgerAccount: ruleLedger.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not create rule.");
      setRules((prev) => [body.rule, ...prev]);
      let updatedCount = typeof body.swept === "number" ? body.swept : 0;
      if (typeof body.swept !== "number") {
        const sweepRes = await fetch(`/api/ca/rules?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "apply", id: body.rule.id }),
        });
        const sweepBody = await sweepRes.json().catch(() => ({}));
        updatedCount = sweepBody.updated ?? 0;
      }
      setStatus(`Rule saved and applied to ${updatedCount} unreviewed rows.`);
      setRulePattern("");
      setRuleName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save rule.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteRule(ruleId: string) {
    const res = await fetch(`/api/ca/rules?workspaceId=${encodeURIComponent(workspaceId)}&id=${encodeURIComponent(ruleId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
    }
  }

  return (
    <div className="ca-stack">
      <div className="ca-actions-sm">
        <button type="button" onClick={() => setTab("coa")} className={`capsule-btn ${tab === "coa" ? "capsule-primary" : "capsule-outline"}`}>
          1. Chart of Accounts ({ledgers.length})
        </button>
        <button type="button" onClick={() => setTab("rules")} className={`capsule-btn ${tab === "rules" ? "capsule-primary" : "capsule-outline"}`}>
          2. Client Narration Rules ({rules.length})
        </button>
        <button type="button" onClick={() => setTab("defaults")} className={`capsule-btn ${tab === "defaults" ? "capsule-primary" : "capsule-outline"}`}>
          3. Voucher &amp; Tax Defaults
        </button>
      </div>

      {status && <div className="status-banner ok">{status}</div>}
      {error && <div className="status warn" role="alert">{error}</div>}

      {tab === "coa" && (
        <section className="workspace-card ca-card-stack-lg">
          <div className="ca-card-row-tight">
            <div>
              <h2 className="ca-card-title">TallyPrime Chart of Accounts</h2>
              <p className="ca-card-subtitle">
                Upload Master XML or Excel (.xlsx). Parent groups (`Bank Accounts`, `Sundry Debtors`, `Indirect Expenses`, `Duties &amp; Taxes`) are parsed automatically.
              </p>
            </div>
            <button type="button" onClick={() => void saveProfile()} disabled={busy} className="capsule-btn capsule-primary">
              {busy ? "Saving…" : "Save Tally Masters Profile"}
            </button>
          </div>

          <div className="workspace-well ca-card-row-tight">
            <input type="file" accept=".xml,.xlsx" className="ca-file-input" onChange={(e) => void handleFileImport(e.target.files?.[0] || null)} />
            <input
              className="workspace-input ca-flex-input-180"
              placeholder="Add ledger manually…"
              value={newLedgerName}
              onChange={(e) => setNewLedgerName(e.target.value)}
            />
            <select className="workspace-input ca-filter-select-lg" value={newLedgerGroup} onChange={(e) => setNewLedgerGroup(e.target.value)}>
              {STANDARD_TALLY_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
            <button type="button" onClick={addManualLedger} className="capsule-btn capsule-outline">
              Add Ledger
            </button>
          </div>

          <div className="ca-actions">
            <input
              className="workspace-input ca-flex-input-md"
              placeholder="Search ledgers…"
              value={ledgerSearch}
              onChange={(e) => { setLedgerSearch(e.target.value); setLedgerPage(0); }}
            />
            <select className="workspace-input ca-filter-select-md" value={groupFilter} onChange={(e) => { setGroupFilter(e.target.value); setLedgerPage(0); }}>
              <option value="all">All Tally Groups ({ledgers.length})</option>
              {availableGroups.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className="ca-table-scroll-box">
            <table className="mobile-card-table ca-table-full">
              <thead>
                <tr>
                  <th scope="col">Ledger Name</th>
                  <th scope="col">Tally Parent Group</th>
                </tr>
              </thead>
              <tbody>
                {pagedLedgers.map((l) => (
                  <tr key={l.name}>
                    <td data-label="Ledger Name">{l.name}</td>
                    <td data-label="Parent Group">{l.group || "Unassigned"}</td>
                  </tr>
                ))}
                {filteredLedgers.length === 0 && (
                  <tr>
                    <td colSpan={2} className="ca-table-empty-sm">
                      No ledgers loaded yet. Import your TallyPrime Chart of Accounts XML or Excel above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filteredLedgers.length > LEDGER_PAGE_SIZE && (
            <div className="pagination">
              <span className="tabular-nums">
                Showing {safeLedgerPage * LEDGER_PAGE_SIZE + 1}–{Math.min((safeLedgerPage + 1) * LEDGER_PAGE_SIZE, filteredLedgers.length)} of {filteredLedgers.length} ledgers
              </span>
              <div>
                <button type="button" className="capsule-btn capsule-outline capsule-xs" disabled={safeLedgerPage <= 0} onClick={() => setLedgerPage((p) => Math.max(0, p - 1))}>
                  Previous
                </button>
                <button type="button" className="capsule-btn capsule-outline capsule-xs" disabled={safeLedgerPage >= totalLedgerPages - 1} onClick={() => setLedgerPage((p) => Math.min(totalLedgerPages - 1, p + 1))}>
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === "rules" && (
        <section className="workspace-card ca-card-stack-lg">
          <h2 className="ca-card-title">Client Narration Rules &amp; Live Preview</h2>
          <div className="ca-form-grid-sm">
            <input className="workspace-input" placeholder="Rule label (optional)" value={ruleName} onChange={(e) => setRuleName(e.target.value)} />
            <input className="workspace-input" placeholder="Narration pattern (min 3 chars)" value={rulePattern} onChange={(e) => setRulePattern(e.target.value)} />
            <input className="workspace-input" list="setup-all-ledgers" placeholder="Target Tally Ledger" value={ruleLedger} onChange={(e) => setRuleLedger(e.target.value)} />
            <datalist id="setup-all-ledgers">
              {ledgers.map((l) => <option key={l.name} value={l.name}>{l.group || ""}</option>)}
            </datalist>
            <button type="button" onClick={() => void createRule()} disabled={busy} className="capsule-btn capsule-primary">
              Save &amp; Apply ({liveMatchCount} matches)
            </button>
          </div>
          <div className="ca-stack-xs">
            {rules.map((r) => (
              <div key={r.id} className="workspace-subcard ca-card-row-sm">
                <div>
                  <strong>{r.pattern}</strong> → <span>{r.ledger_account || r.merchant_name || "Rule"}</span>
                </div>
                <button type="button" onClick={() => void deleteRule(r.id)} className="capsule-btn capsule-outline capsule-xs ca-btn-danger-text">
                  Delete
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "defaults" && (
        <section className="workspace-card ca-defaults-card">
          <h2 className="ca-card-title">Voucher &amp; Tax Defaults</h2>
          <label className="ca-field">
            Tally Company Name (optional metadata)
            <input className="workspace-input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Sharma Logistics Pvt Ltd" />
          </label>
          <label className="ca-check-row">
            <input type="checkbox" checked={enforceCompanyName} disabled onChange={(e) => setEnforceCompanyName(e.target.checked)} />
            Enforce exact Tally Company Name match during XML import (&lt;SVCURRENTCOMPANY&gt;)
          </label>
          <p className="field-hint">
            Company-name lock persistence requires a backend profile RPC update and is temporarily read-only here. You can still toggle it per export.
          </p>
          <label className="ca-field">
            Fallback Primary Bank Ledger (for unmapped statements)
            <input className="workspace-input" list="setup-bank-ledgers" value={bankLedger} onChange={(e) => setBankLedger(e.target.value)} placeholder="e.g. HDFC Bank - 0423" />
            <datalist id="setup-bank-ledgers">
              {filterBankLedgers(ledgers).map((l) => <option key={l.name} value={l.name}>{l.group || "Bank Accounts"}</option>)}
            </datalist>
          </label>
          <label className="ca-field">
            Default Suspense Ledger
            <input className="workspace-input" value={suspenseLedger} onChange={(e) => setSuspenseLedger(e.target.value)} placeholder="Suspense A/c" />
          </label>
          <button type="button" onClick={() => void saveProfile()} disabled={busy} className="capsule-btn capsule-primary ca-btn-start">
            {busy ? "Saving…" : "Save Defaults"}
          </button>
        </section>
      )}
    </div>
  );
}
