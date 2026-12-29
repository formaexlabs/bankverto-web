"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { defaultIndianFyIst, indianFyOptionsIst } from "@/lib/accounting";
import { startVisiblePolling } from "@/lib/visible-polling";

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
  const [financialYear, setFinancialYear] = useState<string>(() => defaultIndianFyIst());
  const [fyAction, setFyAction] = useState<"warn" | "filter" | "clamp">("warn");
  const [dateBasis, setDateBasis] = useState<"posting" | "value">("posting");
  const [enforceCompanyName, setEnforceCompanyName] = useState(Boolean(tallyProfile?.enforce_company_name));
  const [includeInlineMasters, setIncludeInlineMasters] = useState(false);
  const [includeExported, setIncludeExported] = useState(false);
  const [allowUnreviewed, setAllowUnreviewed] = useState(false);
  const [preview, setPreview] = useState<any | null>(null);
  const [masterGroups, setMasterGroups] = useState<Record<string, string>>({});
  const [mastersBusy, setMastersBusy] = useState(false);
  const [jobs, setJobs] = useState<any[]>(initialExports);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const fyOptions = useMemo(() => indianFyOptionsIst(), []);

  const refreshJobs = useCallback(async () => {
    const res = await fetch(
      `/api/export/tally?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`,
      { cache: "no-store" },
    );
    if (!res.ok) return;
    const payload = await res.json().catch(() => null);
    if (Array.isArray(payload?.jobs)) setJobs(payload.jobs);
  }, [workspaceId, clientId]);

  const hasPendingJobs = jobs.some((j) => j.status === "queued" || j.status === "processing");
  useEffect(() => {
    if (!hasPendingJobs) return;
    return startVisiblePolling(refreshJobs, 4000);
  }, [hasPendingJobs, refreshJobs]);

  const selectedDoc = completedDocs.find((d) => d.id === documentId);
  const boundAccount = bankAccounts.find((a) => a.id === selectedDoc?.bank_account_id);
  const effectiveBankLedger = boundAccount?.tally_ledger_name || tallyProfile?.bank_ledger || "";
  const effectiveCompany = tallyProfile?.company || "";
  const effectiveSuspense = tallyProfile?.suspense_ledger || "Suspense A/c";

  const exportBlockedByRole = canMakerReviewer && caRole !== "partner";

  async function runExport(download: boolean, overrideFyAction?: "warn" | "filter" | "clamp") {
    if (!documentId || !effectiveBankLedger) {
      setError("Select a completed statement and ensure its Bank Account has a Tally Bank Ledger mapped.");
      return;
    }
    const activeFyAction = overrideFyAction ?? fyAction;
    if (overrideFyAction) setFyAction(overrideFyAction);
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
          includeExported,
          bankLedger: effectiveBankLedger,
          suspenseLedger: effectiveSuspense,
          format,
          download,
          allowUnreviewed,
          financialYear,
          fyAction: activeFyAction,
          dateBasis,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Export failed.");
      }
      if (download) {
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        if (contentType.includes("application/xml") || contentType.includes("spreadsheetml")) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = format === "tally_xlsx" ? "bankverto-tally-vouchers.xlsx" : "bankverto-tally-vouchers.xml";
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          setStatus(`Downloaded ${format === "tally_xml" ? "Tally XML" : "Tally Excel"} with your exact preview options.`);
        } else {
          const body = await res.json().catch(() => ({}));
          setStatus(`Queued ${format === "tally_xml" ? "Tally XML" : "Tally Excel"} export (${body.exportId}).`);
          await refreshJobs();
        }
      } else {
        const body = await res.json().catch(() => ({}));
        setPreview(body);
        const suggestedByName = new Map<string, string>();
        for (const u of body.unmappedLedgers || []) {
          if (u?.name && u?.suggestedGroup) suggestedByName.set(String(u.name).toLowerCase(), String(u.suggestedGroup));
        }
        const allowedGroups = new Set<string>(body.masterOptions?.groups || []);
        const fallbackGroup = allowedGroups.has("Suspense A/c")
          ? "Suspense A/c"
          : body.masterOptions?.groups?.[0] || "Suspense A/c";
        const nextGroups: Record<string, string> = {};
        for (const name of (body.masterOptions?.names || []).slice(0, 100)) {
          const suggested = suggestedByName.get(String(name).toLowerCase());
          nextGroups[name] = suggested && allowedGroups.has(suggested) ? suggested : fallbackGroup;
        }
        setMasterGroups(nextGroups);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not run export.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadMasterXml() {
    if (!documentId || !effectiveBankLedger || !preview?.masterOptions?.names?.length || mastersBusy) return;
    setMastersBusy(true);
    setError("");
    try {
      const masterSelections = (preview.masterOptions.names as string[]).slice(0, 100).map((name) => ({
        name,
        group: masterGroups[name] || (preview.masterOptions.groups?.includes("Suspense A/c") ? "Suspense A/c" : preview.masterOptions.groups?.[0]) || "Suspense A/c",
      }));
      const res = await fetch(`/api/export/tally?workspaceId=${encodeURIComponent(workspaceId)}&clientId=${encodeURIComponent(clientId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          company: effectiveCompany,
          enforceCompanyName,
          bankLedger: effectiveBankLedger,
          suspenseLedger: effectiveSuspense,
          confirmMasters: true,
          masterSelections,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Could not export Tally Ledger Masters XML.");
      }
      const xml = await res.text();
      const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "bankverto-tally-ledger-masters.xml";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus(`Downloaded Tally Ledger Masters XML (${masterSelections.length} ledger(s)).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not export Tally Ledger Masters XML.");
    } finally {
      setMastersBusy(false);
    }
  }

  return (
    <div className="ca-stack">
      <section className="workspace-card ca-card-stack-sm">
        <h2 className="ca-card-title">Pre-Flight Validation Checklist</h2>
        <div className="ca-kpi-grid-preflight">
          <div className="workspace-subcard">
            <div className="ca-kpi-label-plain">Unmapped Statements</div>
            <div className={`ca-kpi-value-md ${counters.unmappedDocCount ? "is-danger" : "is-verified"}`}>
              {counters.unmappedDocCount}
            </div>
            {counters.unmappedDocCount > 0 && (
              <Link href={`/ca/clients/${clientId}`} className="ca-table-link-sm">Bind Bank Account →</Link>
            )}
          </div>
          <div className="workspace-subcard">
            <div className="ca-kpi-label-plain">Open Suspense A/c Rows</div>
            <div className="ca-kpi-value-md">{counters.suspenseCount}</div>
            {counters.suspenseCount > 0 && (
              <Link href={`/ca/clients/${clientId}/clarifications`} className="ca-table-link-sm">Resolve Suspense →</Link>
            )}
          </div>
          <div className="workspace-subcard">
            <div className="ca-kpi-label-plain">Chart of Accounts</div>
            <div className="ca-kpi-value-md">{(tallyProfile?.ledgers || []).length} ledgers</div>
            <Link href={`/ca/clients/${clientId}/tally-setup`} className="ca-table-link-sm">Manage Masters →</Link>
          </div>
          <div className="workspace-subcard">
            <div className="ca-kpi-label-plain">Balance Continuity Gaps</div>
            <div className={`ca-kpi-value-md ${(accountHealth || []).some((a) => a.continuityGaps?.length) ? "is-danger" : "is-verified"}`}>
              {(accountHealth || []).reduce((sum, a) => sum + (a.continuityGaps?.length ?? 0), 0)}
            </div>
            <Link href={`/ca/clients/${clientId}/reconciliation`} className="ca-table-link-sm">Inspect Continuity →</Link>
          </div>
        </div>
      </section>

      <section className="workspace-card ca-card-stack">
        <h2 className="ca-card-title">Generate TallyPrime XML / Excel</h2>
        <div className="status warn">
          <strong>Experimental — test company first.</strong> Verify import and re-import in a disposable TallyPrime company with synthetic data before relying on production books.
          <ul className="ca-banner-mt">
            <li><strong>Import order:</strong> 1) Import <code>All Masters</code> XML → 2) Refresh Chart of Accounts in Tally Setup → 3) Import <code>Vouchers</code> XML.</li>
            <li><strong>Bank ledger name:</strong> Must match TallyPrime&apos;s exact bank ledger name (case and spacing).</li>
            <li><strong>Educational Mode dates:</strong> TallyPrime Educational Mode only accepts vouchers dated on the 1st, 2nd, or last day of a month.</li>
          </ul>
        </div>
        {exportBlockedByRole && (
          <div className="status warn">
            Staff (Maker) accounts can prepare and review vouchers, while final Tally XML/Excel export requires Partner (Reviewer) approval.
          </div>
        )}
        {status && <div className="status-banner ok">{status}</div>}
        {error && <div className="status warn" role="alert">{error}</div>}

        <div className="ca-form-grid">
          <label className="ca-field">
            Statement
            <select className="workspace-input" value={documentId} onChange={(e) => { setDocumentId(e.target.value); setPreview(null); }}>
              <option value="">Choose completed statement…</option>
              {completedDocs.map((d) => (
                <option key={d.id} value={d.id}>{d.original_filename}</option>
              ))}
            </select>
          </label>
          <label className="ca-field">
            Export Format
            <select className="workspace-input" value={format} onChange={(e) => { setFormat(e.target.value as any); setPreview(null); }}>
              <option value="tally_xml">TallyPrime XML</option>
              <option value="tally_xlsx">TallyPrime Excel (.xlsx)</option>
            </select>
          </label>
          <label className="ca-field">
            Indian Financial Year
            <select className="workspace-input" value={financialYear} onChange={(e) => { setFinancialYear(e.target.value); setFyAction("warn"); setPreview(null); }}>
              {fyOptions.map((fy) => (
                <option key={fy} value={fy}>{fy} (Apr 1 – Mar 31)</option>
              ))}
            </select>
          </label>
          <label className="ca-field">
            Voucher Date Basis
            <select className="workspace-input" value={dateBasis} onChange={(e) => { setDateBasis(e.target.value as "posting" | "value"); setPreview(null); }}>
              <option value="posting">Posting Date</option>
              <option value="value">Value Date</option>
            </select>
          </label>
          <div className="ca-text-13">
            <div className="ca-text-13-strong">Resolved Tally Bank Ledger</div>
            <div className="ca-mt-8">{effectiveBankLedger || "Not mapped — configure on Overview"}</div>
          </div>
        </div>

        <label className="ca-check-row">
          <input type="checkbox" checked={enforceCompanyName} onChange={(e) => setEnforceCompanyName(e.target.checked)} />
          Enforce exact Tally Company Name match during XML import ({effectiveCompany || "none set"})
        </label>
        <label className="ca-check-row">
          <input type="checkbox" checked={includeInlineMasters} onChange={(e) => setIncludeInlineMasters(e.target.checked)} />
          Include newly added ledgers as Tally Masters in XML
        </label>
        <label className="ca-check-row">
          <input type="checkbox" checked={includeExported} onChange={(e) => setIncludeExported(e.target.checked)} />
          Include previously exported transactions
        </label>
        <label className="ca-check-row">
          <input type="checkbox" checked={allowUnreviewed} onChange={(e) => setAllowUnreviewed(e.target.checked)} />
          Route unmapped entries to {effectiveSuspense}
        </label>

        <div className="ca-actions">
          <button type="button" onClick={() => void runExport(false)} disabled={busy} className="capsule-btn capsule-outline">
            Check Vouchers
          </button>
          <button type="button" onClick={() => void runExport(true)} disabled={busy || exportBlockedByRole || Boolean(preview && preview.issueCount > 0)} className="capsule-btn capsule-primary">
            Queue {format === "tally_xml" ? "Tally XML" : "Tally Excel"} Export
          </button>
        </div>

        {preview && (
          <div className="ca-card-stack-sm">
            <div className="workspace-well tabular-nums ca-helper-banner">
              <strong>{preview.ready}</strong> of <strong>{preview.count}</strong> transactions ready ·{" "}
              <strong>{preview.issueCount}</strong> issue(s)
              {typeof preview.warningCount === "number" && preview.warningCount > 0 ? ` · ${preview.warningCount} warning(s)` : ""}
              {preview.summary && (
                <div className="ca-banner-mt">
                  Dr ₹{preview.summary.totalDebit} = Cr ₹{preview.summary.totalCredit} ·{" "}
                  Payment: {preview.summary.byType?.Payment ?? 0} · Receipt: {preview.summary.byType?.Receipt ?? 0} · Contra: {preview.summary.byType?.Contra ?? 0} ·{" "}
                  Missing masters: {preview.summary.missingMasterCount ?? 0}
                </div>
              )}
            </div>
            {preview.fyWarning && preview.fyWarning.outOfFyCount > 0 && (
              <div role="alert" className="caldera-warn-banner">
                <strong>Financial Year boundary check ({preview.fyWarning.financialYear}: {preview.fyWarning.start} to {preview.fyWarning.end})</strong>
                <span>
                  {preview.fyWarning.outOfFyCount} statement row(s) fall outside {preview.fyWarning.financialYear}.
                  {fyAction === "filter" ? " Out-of-FY rows are filtered out." : fyAction === "clamp" ? " Out-of-FY dates are clamped to the FY boundary." : " Choose whether to filter or clamp them."}
                </span>
                <div className="caldera-warn-actions">
                  <button type="button" className={fyAction === "filter" ? "is-active" : undefined} disabled={busy} onClick={() => void runExport(false, "filter")}>
                    Filter to {preview.fyWarning.financialYear}
                  </button>
                  <button type="button" className={fyAction === "clamp" ? "is-active" : undefined} disabled={busy} onClick={() => void runExport(false, "clamp")}>
                    Clamp dates to FY
                  </button>
                  <button type="button" className={fyAction === "warn" ? "is-active" : undefined} disabled={busy} onClick={() => void runExport(false, "warn")}>
                    Keep all dates
                  </button>
                </div>
              </div>
            )}
            {preview.inlineMasterOverflow && (
              <div role="alert" className="status-banner warn ca-helper-banner-sm">
                <strong>Inline Ledger Masters limit exceeded ({preview.inlineMasterTotal} ledgers found).</strong>{" "}
                Inline XML only emits the first 100 ledgers. Export the separate All Masters XML or complete Tally Setup to avoid missing ledgers.
              </div>
            )}
            {Array.isArray(preview.warnings) && preview.warnings.length > 0 && (
              <div role="status" className="status-banner warn ca-helper-banner-sm">
                <strong>Voucher warnings ({preview.warningCount ?? preview.warnings.length}):</strong>
                <ul className="ca-banner-mt">
                  {preview.warnings.slice(0, 10).map((w: any, idx: number) => (
                    <li key={`${w.id}-${w.code}-${idx}`}>{w.message}</li>
                  ))}
                </ul>
              </div>
            )}
            {Array.isArray(preview.issues) && preview.issues.length > 0 && (
              <div role="alert" className="status warn ca-helper-banner-sm">
                <strong>Blocking issues ({preview.issueCount}):</strong>
                <ul className="ca-banner-mt">
                  {preview.issues.slice(0, 10).map((i: any) => (
                    <li key={i.id}>
                      {i.message}{" "}
                      <Link href={`/ca/documents/${documentId}?workspaceId=${encodeURIComponent(workspaceId)}`}>Review statement</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(preview.unmappedCount ?? 0) > 0 && (
              <div className="status-banner warn ca-helper-banner-sm">
                <strong>{preview.unmappedCount}</strong> transaction(s) have unmapped category/counterparty ledgers (routing to {effectiveSuspense}).
                {Array.isArray(preview.unmappedLedgers) && preview.unmappedLedgers.length > 0 && (
                  <div className="ca-banner-mt">
                    Unmapped ledgers: {preview.unmappedLedgers.slice(0, 8).map((u: any) => u.name).join(", ")}
                    {preview.unmappedLedgers.length > 8 ? ` (+${preview.unmappedLedgers.length - 8} more)` : ""}
                  </div>
                )}
              </div>
            )}
            {preview.masterOptions?.names?.length > 0 && preview.masterOptions?.groups?.length > 0 && (
              <div className="workspace-subcard ca-stack-xs ca-text-13">
                <strong>Companion Tally Ledger Masters ({preview.masterOptions.names.length} missing from Chart of Accounts)</strong>
                {preview.masterOptions.names.length > 100 && (
                  <div className="status-banner warn ca-helper-banner-sm">
                    Showing the first 100 missing ledgers. Create the remaining {preview.masterOptions.names.length - 100} ledger(s) directly in TallyPrime before importing vouchers.
                  </div>
                )}
                <div className="ca-masters-list">
                  {(preview.masterOptions.names as string[]).slice(0, 100).map((name) => (
                    <div key={name} className="ca-masters-row">
                      <span>{name}</span>
                      <select
                        className="workspace-input ca-masters-select-wide"
                        value={masterGroups[name] || (preview.masterOptions.groups?.includes("Suspense A/c") ? "Suspense A/c" : preview.masterOptions.groups[0])}
                        onChange={(e) => setMasterGroups((prev) => ({ ...prev, [name]: e.target.value }))}
                      >
                        {(preview.masterOptions.groups as string[]).map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={mastersBusy}
                  onClick={() => void downloadMasterXml()}
                  className="capsule-btn capsule-outline ca-btn-start"
                >
                  {mastersBusy ? "Generating Masters XML…" : "Export Tally Ledger Masters (.xml)"}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="workspace-card ca-card-stack-sm">
        <h2 className="ca-card-title">Export Batch History</h2>
        {jobs.length === 0 ? (
          <p className="muted ca-mb-0">No Tally exports queued for this client yet.</p>
        ) : (
          <table className="mobile-card-table ca-table-full">
            <thead>
              <tr>
                <th scope="col">Format</th>
                <th scope="col" className="numeric">Rows</th>
                <th scope="col">Status</th>
                <th scope="col">Created</th>
                <th scope="col">Download</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td data-label="Format">{j.format === "tally_xml" ? "Tally XML" : "Tally Excel"}</td>
                  <td data-label="Rows" className="numeric tabular-nums">{j.row_count}</td>
                  <td data-label="Status"><span className="pill-tag">{j.status}</span></td>
                  <td data-label="Created" className="tabular-nums">{new Date(j.created_at).toLocaleString()}</td>
                  <td data-label="Download">
                    {j.status === "completed" ? (
                      <a href={`/api/export/jobs/${j.id}/download`} className="capsule-btn capsule-outline capsule-xs">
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
