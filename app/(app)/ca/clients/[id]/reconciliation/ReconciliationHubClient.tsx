"use client";
import Link from "next/link";
import { formatCurrencyDecimal } from "@/lib/decimal-format";
import { billingDestination } from "@/lib/upgrade-routing";

export default function ReconciliationHubClient({
  workspaceId,
  clientId,
  invoices,
  accountHealth,
  canBillAllocations,
}: {
  workspaceId: string;
  clientId: string;
  invoices: any[];
  accountHealth: any[];
  canBillAllocations: boolean;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="workspace-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <div>
            <h2 style={{ fontSize: 18, margin: 0 }}>Bank Balance Continuity &amp; Statement Health</h2>
            <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
              Per-account FY statement coverage, closing balance continuity, and missing month detection.
            </p>
          </div>
          <Link href={`/ca/clients/${clientId}`} className="capsule-btn capsule-outline">
            Manage Bank Accounts
          </Link>
        </div>

        {accountHealth.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>No bank accounts registered yet. Add client bank accounts on the Overview tab.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
            {accountHealth.map((item) => (
              <div key={item.account.id} style={{ padding: 14, borderRadius: 10, border: "1px solid rgba(40,35,31,0.12)", background: "#fff" }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{item.account.bank_name}</div>
                <div style={{ fontSize: 12, color: "var(--color-muted)" }}>
                  Tally Ledger: {item.account.tally_ledger_name}
                </div>
                <div style={{ marginTop: 8, fontSize: 13 }}>
                  Latest Balance:{" "}
                  <strong>{item.health.balance ? formatCurrencyDecimal(item.health.balance, item.account.currency || "INR") : "Not verified"}</strong>
                </div>
                <div style={{ fontSize: 12, marginTop: 4, color: item.continuityGaps.length ? "#b42318" : "var(--color-muted)" }}>
                  {item.continuityGaps.length
                    ? `${item.continuityGaps.length} opening/closing balance gap(s) detected`
                    : `${item.statementCount} statement(s) · ${item.missingMonths.length} missing month(s)`}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="workspace-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <div>
            <h2 style={{ fontSize: 18, margin: 0 }}>Debtor / Creditor Bills &amp; Tally &lt;BILLALLOCATIONS.LIST&gt;</h2>
            <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
              Match bank receipts and payments against open invoices for bill-by-bill TallyPrime reconciliation.
            </p>
          </div>
          {!canBillAllocations && (
            <Link href={billingDestination("ca", workspaceId, "plans")} className="capsule-btn capsule-primary">
              Upgrade to Firm for Bill Allocations
            </Link>
          )}
        </div>

        <table className="mobile-card-table" style={{ width: "100%" }}>
          <thead>
            <tr>
              <th scope="col">Invoice #</th>
              <th scope="col">Party</th>
              <th scope="col">Date</th>
              <th scope="col">Due Date</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {invoices.slice(0, 100).map((inv) => (
              <tr key={inv.id}>
                <td data-label="Invoice #">{inv.invoice_number}</td>
                <td data-label="Party">{inv.counterparty_name}</td>
                <td data-label="Date">{inv.invoice_date}</td>
                <td data-label="Due Date">{inv.due_date || "—"}</td>
                <td data-label="Amount">{formatCurrencyDecimal(inv.amount, inv.currency || "INR")}</td>
                <td data-label="Status"><span className="pill-tag">{inv.status}</span></td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", color: "var(--color-muted)" }}>
                  No invoices uploaded for this client yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
