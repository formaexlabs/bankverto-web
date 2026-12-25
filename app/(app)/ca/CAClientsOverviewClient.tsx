"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import ConfirmAction from "@/app/components/ConfirmAction";

export type CAClientRow = {
  id: string;
  name: string;
  pan_gstin: string | null;
  default_fy_start: number;
  coverageCount: number;
  reviewCount: number;
  suspenseCount?: number;
  balanceHealth?: "ok" | "gaps" | "none";
  lastExportedAt: string | null;
};

export default function CAClientsOverviewClient({
  workspaceId,
  workspaceName,
  planName,
  pagesUsed,
  pageLimit,
  paygBalance,
  canBulkUpload = false,
  initialClients,
}: {
  workspaceId: string;
  workspaceName: string;
  planName: string;
  pagesUsed: number;
  pageLimit: number | null;
  paygBalance: number;
  /** Server-resolved ca_bulk_upload entitlement. */
  canBulkUpload?: boolean;
  initialClients: CAClientRow[];
}) {
  const router = useRouter();
  const [clients, setClients] = useState<CAClientRow[]>(initialClients);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [panGstin, setPanGstin] = useState("");
  const [fyStart, setFyStart] = useState(2025);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");

  async function deleteClient(clientId: string) {
    if (deletingId) return false;
    setDeletingId(clientId);
    setDeleteError("");
    try {
      const res = await fetch(`/api/ca/clients?workspaceId=${encodeURIComponent(workspaceId)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || "Could not delete client.");
      }
      if (body.pending) {
        setDeleteError("Client deletion is still finishing. Retry to remove any remaining files.");
        return false;
      }
      setClients((prev) => prev.filter((item) => item.id !== clientId));
      router.refresh();
      return true;
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete client.");
      return false;
    } finally {
      setDeletingId(null);
    }
  }

  const visible = clients.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || (c.pan_gstin ?? "").toLowerCase().includes(q);
  });

  async function createClient(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/ca/clients?workspaceId=${encodeURIComponent(workspaceId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          panGstin: panGstin.trim() || null,
          defaultFyStart: fyStart,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create client.");
      setClients((prev) => [
        {
          id: data.client.id,
          name: data.client.name,
          pan_gstin: data.client.pan_gstin ?? null,
          default_fy_start: data.client.default_fy_start ?? fyStart,
          coverageCount: 0,
          reviewCount: 0,
          lastExportedAt: null,
        },
        ...prev,
      ]);
      setName("");
      setPanGstin("");
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create client.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="ca-stack">
      {/* CA Quota + Practice Header */}
      <div className="workspace-card ca-card-row">
        <div>
          <span className="caldera-chip-violet ca-chip-mb">
            CA Practice · {workspaceName}
          </span>
          <h1 className="caldera-compact-heading">Clients Overview</h1>
        </div>
        <div className="ca-actions">
          {canBulkUpload ? (
            <CapsuleButton href={`/ca/upload?workspaceId=${encodeURIComponent(workspaceId)}`} variant="outline">
              Bulk Upload
            </CapsuleButton>
          ) : (
            <CapsuleButton href={`/ca/upgrade?workspaceId=${encodeURIComponent(workspaceId)}`} variant="outline">
              Bulk Upload (plan upgrade)
            </CapsuleButton>
          )}
          <button type="button" onClick={() => setModalOpen(true)} className="capsule-btn capsule-primary">
            + Add Client
          </button>
        </div>
      </div>

      {/* Quota & PAYG Strip */}
      <div className="ca-kpi-grid">
        <div className="workspace-card">
          <div className="ca-kpi-label">
            Monthly Page Quota ({planName})
          </div>
          <div className="display-font ca-kpi-value">
            {pagesUsed} / {pageLimit ?? "∞"}
          </div>
        </div>
        <div className="workspace-card">
          <div className="ca-kpi-label">
            PAYG Page Balance
          </div>
          <div className="display-font ca-kpi-value is-violet">
            {paygBalance.toLocaleString("en-IN")} pages
          </div>
          <Link href={`/ca/upgrade?workspaceId=${encodeURIComponent(workspaceId)}`} className="ca-kpi-link">
            Buy PAYG pack or upgrade →
          </Link>
        </div>
        <div className="workspace-card">
          <div className="ca-kpi-label">
            Active Clients
          </div>
          <div className="display-font ca-kpi-value">
            {clients.length}
          </div>
        </div>
      </div>

      {/* Searchable Roster */}
      <div className="workspace-card ca-table-card">
        <div className="ca-table-toolbar">
          <strong className="ca-card-title-sm">Client Roster</strong>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client name or PAN/GSTIN"
            className="workspace-input ca-search-input"
          />
        </div>
        <table className="workspace-ledger-table">
          <thead>
            <tr>
              <th>Client Name</th>
              <th>PAN / GSTIN</th>
              <th>Statement Coverage</th>
              <th>Suspense</th>
              <th>Needs Review</th>
              <th>Balance Health</th>
              <th>Last Exported</th>
              <th>Workspace</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={8} className="ca-table-empty">
                  No clients found. Click &ldquo;+ Add Client&rdquo; to create your first client workspace.
                </td>
              </tr>
            ) : (
              visible.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/ca/clients/${c.id}`} className="ca-table-link">
                      {c.name}
                    </Link>
                  </td>
                  <td className="tabular-nums ca-table-muted">
                    {c.pan_gstin || "—"}
                  </td>
                  <td>
                    <span className={`workspace-pill ${c.coverageCount >= 12 ? "green" : c.coverageCount > 0 ? "lemon" : "grey"}`}>
                      {c.coverageCount} / 12 mos
                    </span>
                  </td>
                  <td>
                    <span className={`workspace-pill ${(c.suspenseCount ?? 0) > 0 ? "lemon" : "green"}`}>
                      {c.suspenseCount ?? 0} open
                    </span>
                  </td>
                  <td>
                    <span className={`workspace-pill ${c.reviewCount > 0 ? "red" : "green"}`}>
                      {c.reviewCount} rows
                    </span>
                  </td>
                  <td>
                    <span className={`workspace-pill ${c.balanceHealth === "ok" ? "green" : c.balanceHealth === "gaps" ? "red" : "grey"}`}>
                      {c.balanceHealth === "ok" ? "Verified" : c.balanceHealth === "gaps" ? "Check Gaps" : "No Statements"}
                    </span>
                  </td>
                  <td className="ca-table-muted-sm tabular-nums">
                    {c.lastExportedAt ? c.lastExportedAt.slice(0, 10) : "Never"}
                  </td>
                  <td>
                    <div className="ca-actions-sm">
                      <Link
                        href={`/ca/clients/${c.id}`}
                        className="capsule-btn capsule-outline ca-btn-compact"
                      >
                        Open Workspace
                      </Link>
                      <ConfirmAction
                        label="Delete"
                        title={`Delete ${c.name}?`}
                        description="This permanently deletes the client, their bank statements, transactions, Tally profile, and exports. Monthly quota already used is not restored."
                        confirmLabel="Delete client"
                        className="capsule-btn capsule-outline"
                        busy={deletingId === c.id}
                        error={deletingId === c.id || deleteError ? deleteError : undefined}
                        onConfirm={() => deleteClient(c.id)}
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Client Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="ca-modal-backdrop"
        >
          <form onSubmit={createClient} className="ca-modal-card">
            <div>
              <span className="caldera-chip-violet ca-chip-mb">CA Client Workspace</span>
              <h2 className="caldera-compact-heading ca-mb-0">Add Client</h2>
              <p className="ca-card-subtitle">
                Isolated ledger, 12-month FY strip, and TallyPrime profile.
              </p>
            </div>
            {error && <div className="status-banner error">{error}</div>}
            <label className="ca-field">
              Client Name
              <input className="workspace-input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sharma Logistics Pvt Ltd" />
            </label>
            <label className="ca-field">
              PAN / GSTIN (Optional)
              <input className="workspace-input" value={panGstin} onChange={(e) => setPanGstin(e.target.value)} placeholder="27AABCS1429B1ZS" maxLength={15} />
            </label>
            <label className="ca-field">
              Default Financial Year
              <select className="workspace-input" value={fyStart} onChange={(e) => setFyStart(Number(e.target.value))}>
                <option value={2025}>FY 2025-26 (Apr 2025 – Mar 2026)</option>
                <option value={2026}>FY 2026-27 (Apr 2026 – Mar 2027)</option>
              </select>
            </label>
            <div className="ca-actions-end">
              <button type="button" className="capsule-btn capsule-outline" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="capsule-btn capsule-primary" disabled={saving}>
                {saving ? "Creating…" : "Create Client"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
