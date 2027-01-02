"use client";
import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import type { CABankAccount } from "@/lib/ca-bank-accounts";
import { formatCurrencyDecimal } from "@/lib/decimal-format";
import { filterBankLedgers, type TallyLedger } from "@/lib/tally-ledgers";
import { billingDestination } from "@/lib/upgrade-routing";
import ConfirmAction from "@/app/components/ConfirmAction";

const ACCOUNT_TYPE_LABELS: Record<CABankAccount["account_type"], string> = {
  current: "Current",
  savings: "Savings",
  od_cc: "OD / CC",
  escrow: "Escrow",
};

const EMPTY_FORM = {
  bank_name: "",
  account_type: "current" as CABankAccount["account_type"],
  tally_ledger_name: "",
  tally_group: "Bank Accounts",
  account_number_last4: "",
  ifsc_code: "",
  currency: "INR",
  opening_balance: "",
};

export default function CAClientBankAccountsCard({
  clientId,
  workspaceId,
  accounts,
  tallyLedgers,
  canManage,
  onAccountsChange,
}: {
  clientId: string;
  workspaceId: string;
  accounts: CABankAccount[];
  tallyLedgers: TallyLedger[];
  canManage: boolean;
  onAccountsChange: (accounts: CABankAccount[]) => void;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [planRequired, setPlanRequired] = useState(false);
  const [status, setStatus] = useState("");

  const bankLedgerSuggestions = useMemo(() => {
    const filtered = filterBankLedgers(tallyLedgers);
    return filtered.length > 0 ? filtered : tallyLedgers;
  }, [tallyLedgers]);

  const endpointBase = `/api/ca/clients/${encodeURIComponent(clientId)}/bank-accounts?workspaceId=${encodeURIComponent(workspaceId)}`;
  const showForm = canManage && (formOpen || accounts.length === 0);

  async function refreshAccounts() {
    if (!canManage || refreshing) return;
    setRefreshing(true);
    setError("");
    setPlanRequired(false);
    setStatus("");
    try {
      const res = await fetch(endpointBase, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403 && body?.code === "plan_required") {
          setPlanRequired(true);
          return;
        }
        throw new Error(body?.error || "Could not load client bank accounts.");
      }
      if (Array.isArray(body.accounts)) {
        onAccountsChange(body.accounts);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load client bank accounts.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canManage || saving) return;

    const bankName = form.bank_name.trim();
    const tallyLedgerName = form.tally_ledger_name.trim();
    const tallyGroup = form.tally_group.trim() || "Bank Accounts";
    const last4 = form.account_number_last4.trim();
    const ifsc = form.ifsc_code.trim().toUpperCase();
    const currency = (form.currency.trim() || "INR").toUpperCase();
    const openingRaw = form.opening_balance.trim();

    if (!bankName || bankName.length > 160 || !tallyLedgerName || tallyLedgerName.length > 160) {
      setError("Bank Name and exact Tally Bank Ledger Name are required (max 160 characters each).");
      return;
    }
    if (!/^[A-Z]{3}$/.test(currency)) {
      setError("Currency must be a 3-letter uppercase code (for example, INR).");
      return;
    }
    if (last4.length > 16) {
      setError("Account number / last 4 digits must be 16 characters or fewer.");
      return;
    }
    if (ifsc.length > 20) {
      setError("IFSC code must be 20 characters or fewer.");
      return;
    }
    if (openingRaw !== "" && !Number.isFinite(Number(openingRaw))) {
      setError("Opening balance must be a valid number.");
      return;
    }

    setSaving(true);
    setError("");
    setPlanRequired(false);
    setStatus("");
    try {
      const res = await fetch(endpointBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bank_name: bankName,
          account_type: form.account_type,
          tally_ledger_name: tallyLedgerName,
          tally_group: tallyGroup,
          account_number_last4: last4 || null,
          ifsc_code: ifsc || null,
          currency,
          opening_balance: openingRaw === "" ? null : Number(openingRaw),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.account?.id) {
        if (res.status === 403 && body?.code === "plan_required") {
          setPlanRequired(true);
          return;
        }
        throw new Error(body?.error || "Could not save bank account.");
      }
      onAccountsChange([...accounts, body.account as CABankAccount]);
      setForm(EMPTY_FORM);
      setFormOpen(false);
      setStatus(`Added "${body.account.bank_name}" mapped to "${body.account.tally_ledger_name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save bank account.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(account: CABankAccount) {
    if (!canManage || deletingId) return false;
    setDeletingId(account.id);
    setError("");
    setPlanRequired(false);
    setStatus("");
    try {
      const res = await fetch(
        `${endpointBase}&accountId=${encodeURIComponent(account.id)}`,
        { method: "DELETE" },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403 && body?.code === "plan_required") {
          setPlanRequired(true);
          return false;
        }
        throw new Error(body?.error || "Could not delete bank account.");
      }
      onAccountsChange(accounts.filter((item) => item.id !== account.id));
      setStatus(`Removed "${account.bank_name}" from this client.`);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete bank account.");
      return false;
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="workspace-card ca-card-stack" aria-labelledby={`bank-accounts-heading-${clientId}`}>
      <div className="ca-card-row-sm">
        <div>
          <h2 id={`bank-accounts-heading-${clientId}`} className="ca-card-title">
            Client Bank &amp; OD Accounts
          </h2>
          <p className="ca-card-subtitle">
            Register savings, current, OD/CC, and escrow accounts with their exact Tally bank ledger names.
          </p>
        </div>

        {canManage ? (
          <div className="ca-actions-sm">
            <button
              type="button"
              className="capsule-btn capsule-outline capsule-sm"
              disabled={refreshing || saving}
              onClick={() => void refreshAccounts()}
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
            {accounts.length > 0 && (
              <button
                type="button"
                className="capsule-btn capsule-primary capsule-sm"
                onClick={() => {
                  setError("");
                  setStatus("");
                  setFormOpen((open) => !open);
                }}
              >
                {formOpen ? "Close Form" : "+ Add Bank Account"}
              </button>
            )}
          </div>
        ) : (
          <span className="pill-tag">Read-only</span>
        )}
      </div>

      {!canManage && (
        <p className="ca-helper-xs">
          Only workspace owners and admins can add or remove client bank accounts.
        </p>
      )}

      {planRequired && (
        <div className="status-banner warn ca-banner-row" role="alert">
          <span>Multi-bank accounts require an active CA plan. Upgrade your practice workspace to add or manage multiple bank and OD accounts.</span>
          <Link href={billingDestination("ca", workspaceId, "plans")} className="capsule-btn capsule-primary capsule-sm">
            View CA Plans
          </Link>
        </div>
      )}

      {error && (
        <div className="status warn" role="alert">
          {error}
        </div>
      )}

      {status && (
        <div className="status" role="status">
          {status}
        </div>
      )}

      <p className="ca-helper-xs">
        New statements auto-match by IFSC, last 4 digits, or bank name during processing. Statements uploaded before registering an account need to be re-uploaded to bind automatically; run cross-bank Contra auto-pairing from the Ledger Workbench.
      </p>

      {accounts.length === 0 ? (
        <p className="ca-helper-sm">
          No bank or OD accounts registered for this client yet.
        </p>
      ) : (
        <div className="ca-form-grid-recon">
          {accounts.map((acc) => {
            const typeLabel = ACCOUNT_TYPE_LABELS[acc.account_type] ?? acc.account_type;
            const openingDisplay =
              acc.opening_balance !== null &&
              acc.opening_balance !== undefined &&
              acc.opening_balance !== "" &&
              Number.isFinite(Number(acc.opening_balance))
                ? formatCurrencyDecimal(String(acc.opening_balance), acc.currency || "INR")
                : null;
            return (
              <div key={acc.id} className="workspace-subcard ca-card-stack">
                <div className="ca-card-row-sm">
                  <div>
                    <div className="ca-recon-title">{acc.bank_name}</div>
                    <div className="ca-recon-ledger">
                      Tally Ledger: {acc.tally_ledger_name}
                    </div>
                  </div>
                  <span className="pill-tag">{typeLabel}</span>
                </div>

                <div className="ca-helper-xs tabular-nums">
                  {[
                    acc.tally_group || "Bank Accounts",
                    acc.account_number_last4 ? `•••• ${acc.account_number_last4}` : null,
                    acc.ifsc_code || null,
                    acc.currency || "INR",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>

                {openingDisplay && (
                  <div className="ca-helper-xs tabular-nums">
                    Opening balance: <strong>{openingDisplay}</strong>
                  </div>
                )}

                {canManage && (
                  <div className="ca-actions-xs">
                    <ConfirmAction
                      label="Remove"
                      title={`Remove ${acc.bank_name}?`}
                      description="This removes the account mapping from this client. Existing statements linked to it will be unbound but not deleted."
                      confirmLabel="Remove account"
                      className="capsule-btn capsule-outline capsule-xs"
                      busy={deletingId === acc.id}
                      onConfirm={() => handleDelete(acc)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <form className="ca-form-section" onSubmit={(e) => void handleAdd(e)} noValidate>
          <div className="ca-form-grid">
            <label className="ca-field">
              Bank Name *
              <input
                type="text"
                className="workspace-input"
                maxLength={160}
                required
                placeholder="e.g. HDFC Bank"
                value={form.bank_name}
                onChange={(e) => setForm((f) => ({ ...f, bank_name: e.target.value }))}
              />
            </label>

            <label className="ca-field">
              Account Type
              <select
                className="workspace-input"
                value={form.account_type}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    account_type: e.target.value as CABankAccount["account_type"],
                  }))
                }
              >
                <option value="current">Current</option>
                <option value="savings">Savings</option>
                <option value="od_cc">OD / CC</option>
                <option value="escrow">Escrow</option>
              </select>
            </label>

            <label className="ca-field">
              Exact Tally Bank Ledger Name *
              <input
                type="text"
                list={`bank-ledgers-${clientId}`}
                className="workspace-input"
                maxLength={160}
                required
                placeholder="e.g. HDFC Bank - Current A/c"
                value={form.tally_ledger_name}
                onChange={(e) => setForm((f) => ({ ...f, tally_ledger_name: e.target.value }))}
              />
            </label>

            <label className="ca-field">
              Tally Group
              <input
                type="text"
                className="workspace-input"
                maxLength={160}
                placeholder="Bank Accounts"
                value={form.tally_group}
                onChange={(e) => setForm((f) => ({ ...f, tally_group: e.target.value }))}
              />
            </label>

            <label className="ca-field">
              Account Number (last 4)
              <input
                type="text"
                className="workspace-input"
                maxLength={16}
                placeholder="e.g. 4321"
                value={form.account_number_last4}
                onChange={(e) => setForm((f) => ({ ...f, account_number_last4: e.target.value }))}
              />
            </label>

            <label className="ca-field">
              IFSC Code
              <input
                type="text"
                className="workspace-input"
                maxLength={20}
                placeholder="e.g. HDFC0001234"
                value={form.ifsc_code}
                onChange={(e) => setForm((f) => ({ ...f, ifsc_code: e.target.value.toUpperCase() }))}
              />
            </label>

            <label className="ca-field">
              Currency
              <input
                type="text"
                className="workspace-input"
                maxLength={3}
                placeholder="INR"
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))}
              />
            </label>

            <label className="ca-field">
              Opening Balance
              <input
                type="number"
                step="0.01"
                className="workspace-input"
                placeholder="Optional"
                value={form.opening_balance}
                onChange={(e) => setForm((f) => ({ ...f, opening_balance: e.target.value }))}
              />
            </label>
          </div>

          <datalist id={`bank-ledgers-${clientId}`}>
            {bankLedgerSuggestions.map((ledger) => (
              <option key={ledger.name} value={ledger.name} />
            ))}
          </datalist>

          <div className="ca-actions-sm">
            <button type="submit" className="capsule-btn capsule-primary capsule-sm" disabled={saving}>
              {saving ? "Saving…" : "Save Bank Account"}
            </button>
            {accounts.length > 0 && (
              <button
                type="button"
                className="capsule-btn capsule-outline capsule-sm"
                disabled={saving}
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setFormOpen(false);
                  setError("");
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
