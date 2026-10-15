"use client";
import { useEffect, useMemo, useState } from "react";
import { narrationReadings } from "@/lib/extraction-evidence";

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
}: {
  documentId: string;
  workspaceId?: string;
  selection: SourceSelection;
  onClose: () => void;
}) {
  const [source, setSource] = useState<{
    url: string;
    mime: string;
    filename: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [removed, setRemoved] = useState(false);
  const [retry, setRetry] = useState(0);
  const [cropFailed, setCropFailed] = useState(false);

  useEffect(() => {
    setCropFailed(false);
  }, [selection.transactionId]);

  useEffect(() => {
    const controller = new AbortController();
    setSource(null);
    setRemoved(false);
    setError("");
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
  const readings = narrationReadings(evidence);
  const engine = typeof evidence.engine === "string" ? evidence.engine : null;
  const family =
    typeof evidence.table_family === "string" ? evidence.table_family : null;
  const block =
    typeof evidence.table_block === "number" ||
    typeof evidence.table_block === "string"
      ? String(evidence.table_block)
      : null;
  const reviewFields = Array.isArray(selection.reviewFields)
    ? selection.reviewFields.filter(
        (value) => typeof value === "string" && value,
      )
    : [];

  return (
    <aside className="source-review" aria-label="Statement source">
      <div className="section-head">
        <h3>Source evidence</h3>
        <button type="button" className="btn small quiet" onClick={onClose}>
          Close source
        </button>
      </div>
      <p>
        <strong>{selection.name}</strong>
      </p>
      <p className="muted">
        {selection.page
          ? "Page " + selection.page
          : "Page reference unavailable"}
        {selection.row ? " · Source row " + selection.row : ""}
        {selection.sourceSerial
          ? " · Printed no. " + selection.sourceSerial
          : ""}
      </p>

      {removed ? (
        <p className="muted">
          The original file was removed after successful processing. Compare the
          extracted narration and source references below with your own copy.
        </p>
      ) : selection.hasCrop && !cropFailed && source ? (
        <figure className="source-crop">
          <figcaption>Exact extracted row</figcaption>
          <img
            src={cropUrl}
            alt={"Source row for " + selection.name}
            onError={() => setCropFailed(true)}
          />
        </figure>
      ) : selection.hasCrop && cropFailed ? (
        <p className="status warn">
          A precise crop is unavailable for this older or transformed source.
          Compare the extracted records with your own copy.
        </p>
      ) : (
        <p className="muted">
          This extraction did not retain row coordinates. Compare the extracted
          records with your own copy.
        </p>
      )}

      <blockquote className="source-narration">
        {selection.narration || "Original narration unavailable."}
      </blockquote>

      {readings.length > 0 && (
        <details className="source-reading-comparison" open>
          <summary>Compare OCR readings</summary>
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
        {engine && (
          <div>
            <span>Extractor</span>
            <strong>{engine}</strong>
          </div>
        )}
        {family && (
          <div>
            <span>Table layout</span>
            <strong>
              {fieldLabel(family)}
              {block ? " · block " + block : ""}
            </strong>
          </div>
        )}
      </div>
      {reviewFields.length > 0 && (
        <div className="source-review-fields">
          <strong>Fields to verify</strong>
          <div>
            {reviewFields.map((field) => (
              <span key={field}>{fieldLabel(field)}</span>
            ))}
          </div>
        </div>
      )}

      {!removed && (
        <details className="full-source-review">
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
                <iframe
                  title={"Source statement, page " + (selection.page || 1)}
                  src={source.url + "#page=" + (selection.page || 1)}
                  referrerPolicy="no-referrer"
                />
              ) : source.mime?.startsWith("image/") ? (
                <img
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
                <a
                  className="btn small"
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                >
                  Open source in a new tab
                </a>
                <button
                  type="button"
                  className="btn small quiet"
                  onClick={() => setRetry((n) => n + 1)}
                >
                  Refresh source link
                </button>
              </div>
              <p className="field-hint">
                The source link expires after two minutes. The row crop is
                generated on demand and is not stored.
              </p>
            </>
          )}
        </details>
      )}
    </aside>
  );
}
