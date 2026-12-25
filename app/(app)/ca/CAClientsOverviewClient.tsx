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
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* CA Quota + Practice Header */}
      <div
        className="workspace-card"
        style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 16 }}
      >
        <div>
          <span className="caldera-chip-violet" style={{ marginBottom: 8 }}>
            CA Practice · {workspaceName}
          </span>
          <h1 className="caldera-compact-heading">Clients Overview</h1>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
        <div className="workspace-card">
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
            Monthly Page Quota ({planName})
          </div>
          <div className="display-font tabular-nums" style={{ fontSize: 36, lineHeight: 1.1, marginTop: 6 }}>
            {pagesUsed} / {pageLimit ?? "∞"}
          </div>
        </div>
        <div className="workspace-card">
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
            PAYG Page Balance
          </div>
          <div className="display-font tabular-nums" style={{ fontSize: 36, lineHeight: 1.1, marginTop: 6, color: "var(--color-violet)" }}>
            {paygBalance.toLocaleString("en-IN")} pages
          </div>
          <Link href={`/ca/upgrade?workspaceId=${encodeURIComponent(workspaceId)}`} style={{ fontSize: 13, fontWeight: 700, color: "var(--color-orange)" }}>
            Buy PAYG pack or upgrade →
          </Link>
        </div>
        <div className="workspace-card">
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
            Active Clients
          </div>
          <div className="display-font tabular-nums" style={{ fontSize: 36, lineHeight: 1.1, marginTop: 6 }}>
            {clients.length}
          </div>
        </div>
      </div>

      {/* Searchable Roster */}
      <div className="workspace-card" style={{ padding: 0, overflowX: "auto" }}>
        <div style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 16 }}>Client Roster</strong>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client name or PAN/GSTIN"
            className="workspace-input"
            style={{ width: 280 }}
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
                <td colSpan={8} style={{ textAlign: "center", padding: 32, color: "var(--color-muted)" }}>
                  No clients found. Click &ldquo;+ Add Client&rdquo; to create your first client workspace.
                </td>
              </tr>
            ) : (
              visible.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/ca/clients/${c.id}`} style={{ fontWeight: 700, textDecoration: "underline" }}>
                      {c.name}
                    </Link>
                  </td>
                  <td className="tabular-nums" style={{ color: "var(--color-muted)" }}>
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
                  <td style={{ fontSize: 13, color: "var(--color-muted)" }}>
                    {c.lastExportedAt ? c.lastExportedAt.slice(0, 10) : "Never"}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <Link
                        href={`/ca/clients/${c.id}`}
                        className="capsule-btn capsule-outline"
                        style={{ height: 34, padding: "4px 14px", fontSize: 13 }}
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
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(7,6,7,0.52)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            zIndex: 60,
          }}
        >
          <form onSubmit={createClient} className="caldera-panel-cream" style={{ maxWidth: 460, width: "100%", padding: 32, display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <span className="caldera-chip-violet" style={{ marginBottom: 8 }}>CA Client Workspace</span>
              <h2 className="caldera-compact-heading" style={{ margin: 0 }}>Add Client</h2>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--color-muted)" }}>
                Isolated ledger, 12-month FY strip, and TallyPrime profile.
              </p>
            </div>
            {error && <div className="status-banner error">{error}</div>}
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Client Name
              <input className="workspace-input" style={{ marginTop: 6 }} required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sharma Logistics Pvt Ltd" />
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              PAN / GSTIN (Optional)
              <input className="workspace-input" style={{ marginTop: 6 }} value={panGstin} onChange={(e) => setPanGstin(e.target.value)} placeholder="27AABCS1429B1ZS" maxLength={15} />
            </label>
            <label style={{ fontSize: 13, fontWeight: 600 }}>
              Default Financial Year
              <select className="workspace-input" style={{ marginTop: 6 }} value={fyStart} onChange={(e) => setFyStart(Number(e.target.value))}>
                <option value={2025}>FY 2025-26 (Apr 2025 – Mar 2026)</option>
                <option value={2026}>FY 2026-27 (Apr 2026 – Mar 2027)</option>
              </select>
            </label>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 8 }}>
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
