"use client";
import { useState } from "react";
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
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 100;
  const totalPages = Math.max(1, Math.ceil(invoices.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedInvoices = invoices.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  return (
    <div className="ca-stack">
      <section className="workspace-card ca-card-stack">
        <div className="ca-card-row-sm">
          <div>
            <h2 className="ca-card-title">Bank Balance Continuity &amp; Statement Health</h2>
            <p className="ca-card-subtitle">
              Per-account FY statement coverage, closing balance continuity, and missing month detection.
            </p>
          </div>
          <Link href={`/ca/clients/${clientId}`} className="capsule-btn capsule-outline">
            Manage Bank Accounts
          </Link>
        </div>

        {accountHealth.length === 0 ? (
          <p className="muted ca-mb-0">No bank accounts registered yet. Add client bank accounts on the Overview tab.</p>
        ) : (
          <div className="ca-form-grid-recon">
            {accountHealth.map((item) => (
              <div key={item.account.id} className="workspace-subcard">
                <div className="ca-recon-title">{item.account.bank_name}</div>
                <div className="ca-recon-ledger">
                  Tally Ledger: {item.account.tally_ledger_name}
                </div>
                <div className="ca-recon-bal">
                  Latest Balance:{" "}
                  <strong>{item.health.balance ? formatCurrencyDecimal(item.health.balance, item.account.currency || "INR") : "Not verified"}</strong>
                </div>
                <div className={`ca-recon-gap ${item.continuityGaps.length ? "is-danger" : ""}`}>
                  {item.continuityGaps.length
                    ? `${item.continuityGaps.length} opening/closing balance gap(s) detected`
                    : `${item.statementCount} statement(s) · ${item.missingMonths.length} missing month(s)`}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="workspace-card ca-card-stack">
        <div className="ca-card-row-sm">
          <div>
            <h2 className="ca-card-title">Debtor / Creditor Bills &amp; Tally &lt;BILLALLOCATIONS.LIST&gt;</h2>
            <p className="ca-card-subtitle">
              Match bank receipts and payments against open invoices for bill-by-bill TallyPrime reconciliation.
            </p>
          </div>
          {!canBillAllocations && (
            <Link href={billingDestination("ca", workspaceId, "plans")} className="capsule-btn capsule-primary">
              Upgrade to Firm for Bill Allocations
            </Link>
          )}
        </div>

        <table className="mobile-card-table ca-table-full">
          <thead>
            <tr>
              <th scope="col">Invoice #</th>
              <th scope="col">Party</th>
              <th scope="col">Date</th>
              <th scope="col">Due Date</th>
              <th scope="col" className="numeric ca-table-num">Amount</th>
              <th scope="col">Direction</th>
            </tr>
          </thead>
          <tbody>
            {pagedInvoices.map((inv) => (
              <tr key={inv.id}>
                <td data-label="Invoice #">{inv.invoice_number}</td>
                <td data-label="Party">{inv.counterparty || inv.counterparty_name || "—"}</td>
                <td data-label="Date" className="tabular-nums">{inv.invoice_date}</td>
                <td data-label="Due Date" className="tabular-nums">{inv.due_date || "—"}</td>
                <td data-label="Amount" className="numeric ca-table-num">{formatCurrencyDecimal(String(inv.amount), inv.currency || "INR")}</td>
                <td data-label="Direction"><span className="pill-tag">{inv.direction || inv.status || "—"}</span></td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={6} className="ca-table-empty-sm">
                  No debtor or creditor invoices recorded for this client yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {invoices.length > PAGE_SIZE && (
          <div className="pagination">
            <span className="tabular-nums">
              Showing {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, invoices.length)} of {invoices.length} invoices
            </span>
            <div>
              <button type="button" className="capsule-btn capsule-outline capsule-xs" disabled={safePage <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                Previous
              </button>
              <button type="button" className="capsule-btn capsule-outline capsule-xs" disabled={safePage >= totalPages - 1} onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}>
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
