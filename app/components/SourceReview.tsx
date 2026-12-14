"use client";
import Image from "next/image";
import LocalStatementSource from "./LocalStatementSource";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatDate } from "@/lib/display-date";
import { financialFaultLabel, narrationReadings } from "@/lib/extraction-evidence";

export type SourceSelection = {
  transactionId: string;
  page: number | null;
  row: number | null;
  narration: string;
  name: string;
  sourceSerial?: string | null;
  hasCrop?: boolean;
  financialConfidence?: number | null;
  narrationConfidence?: number | null;
  reviewFields?: string[] | null;
  extractionEvidence?: Record<string, unknown> | null;
};

function confidence(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return "Not scored";
  const normalized = Math.max(0, Math.min(1, Number(value)));
  return Math.round(normalized * 100) + "%";
}

function fieldLabel(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SourceReview({
  documentId,
  workspaceId,
  selection,
  onClose,
  sourceSha256,
  focusOnOpen=true,
}: {
  documentId: string;
  workspaceId?: string;
  selection: SourceSelection;
  onClose: () => void;
  sourceSha256?:string|null;
  focusOnOpen?:boolean;
}) {
  const headingId=useId();
  const heading=useRef<HTMLHeadingElement>(null);
  const returnFocus=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    if(!focusOnOpen)return;
    returnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    heading.current?.focus();
    return()=>{if(returnFocus.current?.isConnected)returnFocus.current.focus({preventScroll:true})};
  },[focusOnOpen]);
  const [source, setSource] = useState<{
    url: string;
    mime: string;
    filename: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [removed, setRemoved] = useState(false);
  const [retry, setRetry] = useState(0);
  const [failedCrop, setFailedCrop] = useState<string|null>(null);
  const cropFailed=failedCrop===selection.transactionId;

  const sourceKey=JSON.stringify([documentId,workspaceId,retry]);
  const [renderedSource,setRenderedSource]=useState(sourceKey);
  if(renderedSource!==sourceKey){setRenderedSource(sourceKey);setSource(null);setRemoved(false);setError('');}

  useEffect(() => {
    const controller = new AbortController();
    fetch(
      "/api/documents/" +
        documentId +
        "/source" +
        (workspaceId ? "?workspaceId=" + encodeURIComponent(workspaceId) : ""),
      { signal: controller.signal, cache: "no-store" },
    )
      .then(async (r) => {
        const b = await r.json();
        if (controller.signal.aborted) return;
        if (r.status === 410) {
          setRemoved(true);
          setError("");
          return;
        }
        if (!r.ok) throw Error(b.error || "Source unavailable.");
        setSource(b);
        setError("");
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Source unavailable.");
      });
    return () => controller.abort();
  }, [documentId, workspaceId, retry]);

  const cropUrl = useMemo(() => {
    const params = new URLSearchParams({
      transactionId: selection.transactionId,
    });
    if (workspaceId) params.set("workspaceId", workspaceId);
    return "/api/documents/" + documentId + "/source-crop?" + params.toString();
  }, [documentId, workspaceId, selection.transactionId]);

  const evidence = selection.extractionEvidence || {};
  const isGrid=evidence.source_unit==="grid_chunk";
  const readings = narrationReadings(evidence);
  const fault=financialFaultLabel(evidence);
  const reviewFields = Array.isArray(selection.reviewFields)
    ? selection.reviewFields.filter(
        (value) => typeof value === "string" && value,
      )
    : [];
  const rawExpiresAt = typeof evidence.review_source_expires_at === "string" ? evidence.review_source_expires_at : null;
  const retentionLabel = removed
    ? "Source PDF auto-deleted per retention policy"
    : rawExpiresAt && Number.isFinite(Date.parse(rawExpiresAt))
      ? `Source PDF auto-deletes ${formatDate(rawExpiresAt)}`
      : "Temporary source PDF auto-deletes after review window";

  return (
    <aside className="source-review" aria-labelledby={headingId}>
      <div className="section-head">
        <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:8}}>
          <h3 id={headingId} ref={heading} tabIndex={-1}>Source evidence</h3>
          <span
            style={{
              display:"inline-flex",
              alignItems:"center",
              padding:"3px 10px",
              borderRadius:999,
              fontSize:12,
              background:"rgba(40,35,31,0.06)",
              color:"var(--color-ink-muted, #61594f)",
              border:"1px solid rgba(40,35,31,0.1)",
            }}
          >
            {retentionLabel}
          </span>
        </div>
        <button type="button" className="btn small quiet" onClick={onClose}>
          Close source
        </button>
      </div>
      {fault&&<p className="status warn" role="note">{fault}. Compare the printed source; no correction was applied.</p>}
      <div className="source-record-heading">
      <p className="source-record-label">Selected transaction</p>
      <p className="source-record-name"><strong>{selection.name}</strong></p>
      <p className="muted">
        {selection.page
          ? (isGrid?"Spreadsheet chunk ":"Page ") + selection.page
          : (isGrid?"Chunk reference unavailable":"Page reference unavailable")}
        {selection.row ? (isGrid?" · Extracted row ":" · Source row ") + selection.row : ""}
        {selection.sourceSerial
          ? " · Printed no. " + selection.sourceSerial
          : ""}
      </p>
      </div>

      {removed ? (
        <p className="muted">
          The original file was removed after successful processing. Compare the
          extracted narration and source references below with your own copy.
        </p>
      ) : error ? (
        <div className="source-load-error" role="alert"><p>{error}</p><button type="button" className="btn small" onClick={()=>setRetry(n=>n+1)}>Retry source</button></div>
      ) : !source ? (
        <p className="source-loading" role="status">Opening source evidence…</p>
      ) : selection.hasCrop && !cropFailed && source ? (
        <figure className="source-crop">
          <figcaption>Exact extracted row</figcaption>
          <Image unoptimized width={1800} height={1200} style={{width:"100%",height:"auto"}}
            src={cropUrl}
            alt={"Source row for " + selection.name}
            onError={() => setFailedCrop(selection.transactionId)}
          />
        </figure>
      ) : selection.hasCrop && cropFailed ? (
        <p className="status warn">
          A row preview is unavailable. Compare these records with your original statement.
        </p>
      ) : (
        <p className="muted">
          A row preview is unavailable. Compare these records with your original statement.
        </p>
      )}

      {removed&&!isGrid&&sourceSha256&&<LocalStatementSource key={documentId+":"+sourceSha256} sourceSha256={sourceSha256} page={selection.page}/>}
      <div className="source-narration-section">
        <p className="source-record-label">Original bank narration</p>
        <blockquote className="source-narration">
          {selection.narration || "Original narration unavailable."}
        </blockquote>
      </div>

      {readings.length > 0 && (
        <details className="source-reading-comparison" open>
          <summary>Compare scan readings</summary>
          <p className="muted">
            The scan produced different spellings. Check the letters against the
            source before marking this row reviewed.
          </p>
          {readings.map((reading, index) => (
            <dl key={index}>
              <div>
                <dt>First read</dt>
                <dd>{reading.first}</dd>
              </div>
              <div>
                <dt>Second read</dt>
                <dd>{reading.second}</dd>
              </div>
            </dl>
          ))}
        </details>
      )}

      <div className="source-evidence-grid" aria-label="Extraction evidence">
        <div>
          <span>Financial evidence</span>
          <strong>{confidence(selection.financialConfidence)}</strong>
        </div>
        <div>
          <span>Narration evidence</span>
          <strong>{confidence(selection.narrationConfidence)}</strong>
        </div>
      </div>
      {reviewFields.length > 0 && (
        <div className="source-review-fields">
          <strong>Fields to verify</strong>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
            {reviewFields.map((field) => (
              <span
                key={field}
                className="source-review-pill"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "3px 10px",
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 600,
                  background: "#fef3c7",
                  color: "#92400e",
                  border: "1px solid #fde68a",
                }}
              >
                {fieldLabel(field)}
              </span>
            ))}
          </div>
        </div>
      )}

      {!removed && (
        <details className="full-source-review" open={!focusOnOpen||undefined}>
          <summary>Open full source page</summary>
          {error ? (
            <p role="alert">
              {error}{" "}
              <button
                type="button"
                className="btn small"
                onClick={() => setRetry((n) => n + 1)}
              >
                Retry source
              </button>
            </p>
          ) : !source ? (
            <p role="status">Opening source…</p>
          ) : (
            <>
              {source.mime === "application/pdf" ? (
                <div className="source-pdf-preview">
                  <div className="source-pdf-frame-wrap">
                    <iframe
                      className="source-pdf-frame"
                      title={"Source statement, page " + (selection.page || 1)}
                      src={source.url + "#page=" + (selection.page || 1)}
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div
                    className="source-pdf-mobile-card"
                    style={{
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "#ffffff",
                      border: "1px solid rgba(40,35,31,0.12)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                      Page {selection.page || 1}{selection.row ? ` · Row ${selection.row}` : ""} · Open in your device PDF viewer for crisp zoom on iOS &amp; Android.
                    </p>
                    <a
                      className="btn primary"
                      href={source.url + "#page=" + (selection.page || 1)}
                      target="_blank"
                      rel="noopener noreferrer"
                      referrerPolicy="no-referrer"
                      style={{ width: "100%", textAlign: "center" }}
                    >
                      Open PDF page {selection.page || 1}
                    </a>
                  </div>
                </div>
              ) : source.mime?.startsWith("image/") ? (
                <Image unoptimized width={1800} height={1200} style={{width:"100%",height:"auto"}}
                  src={source.url}
                  alt="Original statement scan"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <p className="muted">
                  Open the original file to inspect its rows.
                </p>
              )}
              <div className="source-actions">
                {source.mime !== "application/pdf" && (
                  <a
                    className="btn small"
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                  >
                    Open source in a new tab
                  </a>
                )}
                <button
                  type="button"
                  className="btn small quiet"
                  onClick={() => setRetry((n) => n + 1)}
                >
                  Refresh source link
                </button>
              </div>
            </>
          )}
        </details>
      )}
    </aside>
  );
}
