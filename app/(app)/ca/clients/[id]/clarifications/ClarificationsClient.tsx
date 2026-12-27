"use client";
import { useState } from "react";
import Link from "next/link";
import type { TallyLedger } from "@/lib/tally-ledgers";
import { billingDestination } from "@/lib/upgrade-routing";

export default function ClarificationsClient({
  workspaceId,
  clientId,
  suspenseRows,
  ledgers,
  canRoundtrip,
}: {
  workspaceId: string;
  clientId: string;
  suspenseRows: any[];
  ledgers: TallyLedger[];
  canRoundtrip: boolean;
}) {
  const [proposals, setProposals] = useState<any[]>([]);
  const [selectedLedgers, setSelectedLedgers] = useState<Record<string, string>>({});
  const [saveRules, setSaveRules] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 100;
  const totalPages = Math.max(1, Math.ceil(suspenseRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedSuspense = suspenseRows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function handleReplyUpload(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const { unzipSync, strFromU8 } = await import("fflate");
      const archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
      const sheet = archive["xl/worksheets/sheet1.xml"];
      if (!sheet) throw new Error("Invalid Excel workbook: missing sheet1.xml.");
      const parseXml = (s: string) => new DOMParser().parseFromString(s, "application/xml");
      const shared = archive["xl/sharedStrings.xml"]
        ? Array.from(parseXml(strFromU8(archive["xl/sharedStrings.xml"])).getElementsByTagName("si")).map((si) =>
            Array.from(si.getElementsByTagName("t")).map((t) => t.textContent).join(""),
          )
        : [];
      const xmlRows = Array.from(parseXml(strFromU8(sheet)).getElementsByTagName("row")).map((row) =>
        Object.fromEntries(
          Array.from(row.getElementsByTagName("c")).map((c) => {
            const ref = c.getAttribute("r")?.match(/^[A-Z]+/)?.[0] || "";
            const type = c.getAttribute("t");
            const v = c.getElementsByTagName("v")[0]?.textContent || "";
            const val =
              type === "s"
                ? shared[Number(v)] || ""
                : type === "inlineStr"
                  ? Array.from(c.getElementsByTagName("t")).map((t) => t.textContent).join("")
                  : v;
            return [ref, val];
          }),
        ),
      );
      const entries = xmlRows
        .slice(1)
        .filter((r) => r.A && r.G)
        .map((r) => ({
          transactionId: String(r.A),
          clientExplanation: String(r.G),
          ...(r.E ? { debitAmount: String(r.E) } : {}),
          ...(r.F ? { creditAmount: String(r.F) } : {}),
        }));

      if (!entries.length) throw new Error("No client explanations found in column G.");

      const res = await fetch(`/api/ca/clients/${clientId}/suspense-roundtrip?workspaceId=${encodeURIComponent(workspaceId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", entries }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not match client replies.");
      setProposals(body.proposals || []);
      const initial: Record<string, string> = {};
      const ruleInit: Record<string, boolean> = {};
      for (const p of body.proposals || []) {
        if (p.proposedLedger) initial[p.transactionId] = p.proposedLedger;
        ruleInit[p.transactionId] = p.confidence === "high";
      }
      setSelectedLedgers(initial);
      setSaveRules(ruleInit);
      setStatus(`Matched ${body.proposals?.length ?? 0} client replies against your Tally Chart of Accounts.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not parse Excel reply.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(e: React.MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const url = `/api/ca/clients/${clientId}/suspense-roundtrip?workspaceId=${encodeURIComponent(workspaceId)}`;
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Could not download the suspense workbook. Please try again.");
        return;
      }
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="?([^";]+)"?/i);
      const filename = match?.[1] || "Suspense_Query.xlsx";
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setError("Could not download the suspense workbook. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function applyAll() {
    setBusy(true);
    setError("");
    try {
      const updates = proposals
        .filter((p) => selectedLedgers[p.transactionId]?.trim())
        .map((p) => {
          const tx = suspenseRows.find((r) => r.id === p.transactionId);
          return {
            transactionId: p.transactionId,
            ledgerAccount: selectedLedgers[p.transactionId],
            saveRule: Boolean(saveRules[p.transactionId]),
            pattern: tx?.raw_narration || p.clientExplanation,
          };
        });
      const res = await fetch(`/api/ca/clients/${clientId}/suspense-roundtrip?workspaceId=${encodeURIComponent(workspaceId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "apply", updates }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not apply updates.");
      setStatus(`Applied ${body.applied} ledger update(s) and saved ${body.rulesCreated} permanent rule(s).`);
      setProposals([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Apply failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ca-stack">
      <section className="workspace-card ca-card-row-tight">
        <div>
          <h2 className="ca-card-title">Suspense &amp; Client Query Loop ({suspenseRows.length} open)</h2>
          <p className="ca-card-subtitle">
            Export unresolved Suspense A/c rows to Excel for client clarification, then re-import their replies to auto-map ledgers and create rules.
          </p>
        </div>
        {canRoundtrip ? (
          <div className="ca-actions">
            <a
              href={`/api/ca/clients/${clientId}/suspense-roundtrip?workspaceId=${encodeURIComponent(workspaceId)}`}
              className="capsule-btn capsule-primary"
              aria-disabled={busy || undefined}
              onClick={(e) => void handleDownload(e)}
            >
              Download Client Query Excel
            </a>
            <label className="capsule-btn capsule-outline ca-btn-file">
              Upload Client Reply Excel
              <input type="file" accept=".xlsx" hidden disabled={busy} onChange={(e) => void handleReplyUpload(e.target.files?.[0] || null)} />
            </label>
          </div>
        ) : (
          <Link href={billingDestination("ca", workspaceId, "plans")} className="capsule-btn capsule-primary">
            Upgrade to Practice (Pro) for Excel Round-Trip
          </Link>
        )}
      </section>

      {status && <div className="status-banner ok">{status}</div>}
      {error && <div className="status warn" role="alert">{error}</div>}

      {proposals.length > 0 && (
        <section className="workspace-card ca-card-stack">
          <div className="ca-card-row-tight">
            <h3 className="ca-card-title-sm">Proposed Ledger Updates from Client Reply</h3>
            <button type="button" onClick={() => void applyAll()} disabled={busy} className="capsule-btn capsule-primary">
              Apply Updates &amp; Save Permanent Rules
            </button>
          </div>
          <datalist id="suspense-ledgers">
            {ledgers.map((l) => <option key={l.name} value={l.name}>{l.group || ""}</option>)}
          </datalist>
          <table className="mobile-card-table ca-table-full">
            <thead>
              <tr>
                <th scope="col">Client Explanation</th>
                <th scope="col">Confidence</th>
                <th scope="col">Target Tally Ledger</th>
                <th scope="col">Save Rule</th>
              </tr>
            </thead>
            <tbody>
              {proposals.map((p) => (
                <tr key={p.transactionId}>
                  <td data-label="Explanation">{p.clientExplanation}</td>
                  <td data-label="Confidence"><span className="pill-tag">{p.confidence}</span></td>
                  <td data-label="Tally Ledger">
                    <input
                      className="workspace-input"
                      list="suspense-ledgers"
                      value={selectedLedgers[p.transactionId] || ""}
                      onChange={(e) => setSelectedLedgers((prev) => ({ ...prev, [p.transactionId]: e.target.value }))}
                    />
                  </td>
                  <td data-label="Save Rule">
                    <input
                      type="checkbox"
                      checked={Boolean(saveRules[p.transactionId])}
                      onChange={(e) => setSaveRules((prev) => ({ ...prev, [p.transactionId]: e.target.checked }))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="workspace-card ca-table-card">
        <table className="mobile-card-table ca-table-full">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Narration</th>
              <th scope="col">Direction</th>
              <th scope="col" className="numeric ca-table-num">Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            {pagedSuspense.map((r) => (
              <tr key={r.id}>
                <td data-label="Date" className="tabular-nums">{r.transaction_date}</td>
                <td data-label="Narration">{r.raw_narration || r.humanized_description}</td>
                <td data-label="Direction">{r.direction}</td>
                <td data-label="Amount" className="numeric ca-table-num">{r.amount}</td>
              </tr>
            ))}
            {suspenseRows.length === 0 && (
              <tr>
                <td colSpan={4} className="ca-table-empty-sm">
                  Zero open Suspense A/c rows for this financial year.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {suspenseRows.length > PAGE_SIZE && (
          <div className="pagination ca-table-pagination-sm">
            <span className="tabular-nums">
              Showing {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, suspenseRows.length)} of {suspenseRows.length} rows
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
