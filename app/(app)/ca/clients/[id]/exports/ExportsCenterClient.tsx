"use client";
import { useMemo, useState } from "react";
import Link from "next/link";

export default function ExportsCenterClient({
  workspaceId,
  clientId,
  documents,
  bankAccounts,
  tallyProfile,
  initialExports,
  counters,
  accountHealth,
  caRole,
  canMakerReviewer,
}: {
  workspaceId: string;
  clientId: string;
  documents: any[];
  bankAccounts: any[];
  tallyProfile: any;
  initialExports: any[];
  counters: { suspenseCount: number; pendingReviewCount: number; bankAccountCount: number; unmappedDocCount: number };
  accountHealth?: any[];
  caRole: "partner" | "staff";
  canMakerReviewer: boolean;
}) {
  const completedDocs = useMemo(() => documents.filter((d) => d.status === "completed"), [documents]);
  const [documentId, setDocumentId] = useState(completedDocs[0]?.id || "");
  const [format, setFormat] = useState<"tally_xml" | "tally_xlsx">("tally_xml");
  const [enforceCompanyName, setEnforceCompanyName] = useState(Boolean(tallyProfile?.enforce_company_name));
  const [includeInlineMasters, setIncludeInlineMasters] = useState(false);
  const [allowUnreviewed, setAllowUnreviewed] = useState(false);
  const [preview, setPreview] = useState<any | null>(null);
  const [jobs] = useState<any[]>(initialExports);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const selectedDoc = completedDocs.find((d) => d.id === documentId);
  const boundAccount = bankAccounts.find((a) => a.id === selectedDoc?.bank_account_id);
  const effectiveBankLedger = boundAccount?.tally_ledger_name || tallyProfile?.bank_ledger || "";
  const effectiveCompany = tallyProfile?.company || "";
  const effectiveSuspense = tallyProfile?.suspense_ledger || "Suspense A/c";

  const exportBlockedByRole = canMakerReviewer && caRole !== "partner";

  async function runExport(download: boolean) {
    if (!documentId || !effectiveBankLedger) {
      setError("Select a completed statement and ensure its Bank Account has a Tally Bank Ledger mapped.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch(`/api/export/tally?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          company: effectiveCompany,
          enforceCompanyName,
          includeInlineMasters,
          bankLedger: effectiveBankLedger,
          suspenseLedger: effectiveSuspense,
          format,
          download,
          allowUnreviewed,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Export failed.");
      if (download) {
        setStatus(`Queued ${format === "tally_xml" ? "Tally XML" : "Tally Excel"} export (${body.exportId}).`);
      } else {
        setPreview(body);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run export.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="workspace-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h2 style={{ fontSize: 18, margin: 0 }}>Pre-Flight Validation Checklist</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
          <div style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(40,35,31,0.1)" }}>
            <div style={{ fontSize: 12, color: "var(--color-muted)" }}>Unmapped Statements</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: counters.unmappedDocCount ? "#b42318" : "#15803d" }}>
              {counters.unmappedDocCount}
            </div>
            {counters.unmappedDocCount > 0 && (
              <Link href={`/ca/clients/${clientId}`} style={{ fontSize: 12, textDecoration: "underline" }}>Bind Bank Account →</Link>
            )}
          </div>
          <div style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(40,35,31,0.1)" }}>
            <div style={{ fontSize: 12, color: "var(--color-muted)" }}>Open Suspense A/c Rows</div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{counters.suspenseCount}</div>
            {counters.suspenseCount > 0 && (
              <Link href={`/ca/clients/${clientId}/clarifications`} style={{ fontSize: 12, textDecoration: "underline" }}>Resolve Suspense →</Link>
            )}
          </div>
          <div style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(40,35,31,0.1)" }}>
            <div style={{ fontSize: 12, color: "var(--color-muted)" }}>Chart of Accounts</div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{(tallyProfile?.ledgers || []).length} ledgers</div>
            <Link href={`/ca/clients/${clientId}/tally-setup`} style={{ fontSize: 12, textDecoration: "underline" }}>Manage Masters →</Link>
          </div>
          <div style={{ padding: 12, borderRadius: 8, border: "1px solid rgba(40,35,31,0.1)" }}>
            <div style={{ fontSize: 12, color: "var(--color-muted)" }}>Balance Continuity Gaps</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: (accountHealth || []).some((a) => a.continuityGaps?.length) ? "#b42318" : "#15803d" }}>
              {(accountHealth || []).reduce((sum, a) => sum + (a.continuityGaps?.length ?? 0), 0)}
            </div>
            <Link href={`/ca/clients/${clientId}/reconciliation`} style={{ fontSize: 12, textDecoration: "underline" }}>Inspect Continuity →</Link>
          </div>
        </div>
      </section>

      <section className="workspace-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 style={{ fontSize: 18, margin: 0 }}>Generate TallyPrime XML / Excel</h2>
        {exportBlockedByRole && (
          <div className="status warn">
            Staff (Maker) accounts can prepare and review vouchers, while final Tally XML/Excel export requires Partner (Reviewer) approval.
          </div>
        )}
        {status && <div className="status-banner ok">{status}</div>}
        {error && <div className="status warn" role="alert">{error}</div>}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Statement
            <select className="workspace-input" style={{ marginTop: 6 }} value={documentId} onChange={(e) => { setDocumentId(e.target.value); setPreview(null); }}>
              <option value="">Choose completed statement…</option>
              {completedDocs.map((d) => (
                <option key={d.id} value={d.id}>{d.original_filename}</option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Export Format
            <select className="workspace-input" style={{ marginTop: 6 }} value={format} onChange={(e) => setFormat(e.target.value as any)}>
              <option value="tally_xml">TallyPrime XML</option>
              <option value="tally_xlsx">TallyPrime Excel (.xlsx)</option>
            </select>
          </label>
          <div style={{ fontSize: 13 }}>
            <div style={{ fontWeight: 600 }}>Resolved Tally Bank Ledger</div>
            <div style={{ marginTop: 8 }}>{effectiveBankLedger || "Not mapped — configure on Overview"}</div>
          </div>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={enforceCompanyName} onChange={(e) => setEnforceCompanyName(e.target.checked)} />
          Enforce exact Tally Company Name match during XML import ({effectiveCompany || "none set"})
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={includeInlineMasters} onChange={(e) => setIncludeInlineMasters(e.target.checked)} />
          Include newly added ledgers as Tally Masters in XML
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={allowUnreviewed} onChange={(e) => setAllowUnreviewed(e.target.checked)} />
          Route unmapped entries to {effectiveSuspense}
        </label>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" onClick={() => void runExport(false)} disabled={busy} className="capsule-btn capsule-outline">
            Check Vouchers
          </button>
          <button type="button" onClick={() => void runExport(true)} disabled={busy || exportBlockedByRole} className="capsule-btn capsule-primary">
            Queue {format === "tally_xml" ? "Tally XML" : "Tally Excel"} Export
          </button>
        </div>

        {preview && (
          <div style={{ padding: 12, borderRadius: 8, background: "rgba(40,35,31,0.04)", fontSize: 13 }}>
            <strong>{preview.ready}</strong> of <strong>{preview.count}</strong> transactions ready ·{" "}
            <strong>{preview.issueCount}</strong> issue(s)
          </div>
        )}
      </section>

      <section className="workspace-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h2 style={{ fontSize: 18, margin: 0 }}>Export Batch History</h2>
        {jobs.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>No Tally exports queued for this client yet.</p>
        ) : (
          <table className="mobile-card-table" style={{ width: "100%" }}>
            <thead>
              <tr>
                <th scope="col">Format</th>
                <th scope="col">Rows</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col">Download</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td data-label="Format">{j.format === "tally_xml" ? "Tally XML" : "Tally Excel"}</td>
                  <td data-label="Rows">{j.row_count}</td>
                  <td data-label="Status"><span className="pill-tag">{j.status}</span></td>
                  <td data-label="Created">{new Date(j.created_at).toLocaleString()}</td>
                  <td data-label="Download">
                    {j.status === "completed" ? (
                      <a href={`/api/export/jobs/${j.id}/download`} className="capsule-btn capsule-outline" style={{ height: 28, fontSize: 12 }}>
                        Download
                      </a>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
