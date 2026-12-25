"use client";
import { useState } from "react";
import Link from "next/link";
import {
  buildCancellationDraft,
  buildCancellationMailto,
  computeExpectedEndDate,
  getCancelGuide,
  type RecurringClassification,
  type SubscriptionStatus,
} from "@/lib/subscriptions/cancel-guides";

export type SubscriptionItem = {
  id: string | null;
  display_name: string;
  /** Original counterparty name; used for matching/suppression so it stays stable when display_name is expanded. */
  match_name: string;
  billing_cycle: string;
  average_amount: string;
  currency: string;
  payment_rail: string;
  classification: RecurringClassification;
  last_charged_at: string;
  next_expected_at: string | null;
  status: SubscriptionStatus;
  cancel_requested_at: string | null;
  expected_end_date: string | null;
  verified_stopped_at: string | null;
  charged_again_at: string | null;
};

export type PlanStatus = "paid" | "free" | "unverified";

export type SubscriptionCounts = {
  totalActive: number;
  visibleActive: number;
  lockedActive: number;
};

const PILL_STYLE: React.CSSProperties = {
  whiteSpace: "nowrap",
  flexShrink: 0,
};

function itemKey(item: SubscriptionItem): string {
  return `${item.match_name}::${item.currency}`;
}

function isStoppedStatus(status: SubscriptionStatus): boolean {
  return status === "stopped_tracking" || status === "revoked" || status === "cancelled";
}

function isCommitmentOrTransfer(classification: RecurringClassification): boolean {
  return classification === "loan_emi" || classification === "brokerage_transfer";
}

function formatMoney(value: string | number, currency: string): string {
  const code = /^[A-Za-z]{3}$/.test(currency || "") ? currency.toUpperCase() : "INR";
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return formatter.format((typeof value === "string" ? value : numeric) as number);
}

function statusPillMeta(status: SubscriptionStatus): { label: string; className: string } | null {
  if (status === "cancel_requested") return { label: "Cancel requested", className: "workspace-pill orange" };
  if (status === "charged_again") return { label: "Charged again", className: "workspace-pill red" };
  if (status === "verified_stopped") return { label: "Verified stopped", className: "workspace-pill green" };
  if (isStoppedStatus(status)) return { label: "Hidden", className: "workspace-pill grey" };
  return null;
}

function methodLabel(method: string): string {
  if (method === "app_store") return "App store";
  if (method === "upi_app") return "UPI app";
  if (method === "email") return "Email";
  return "Web portal";
}

export default function SubscriptionsClient({
  initialItems,
  planStatus,
  counts,
}: {
  initialItems: SubscriptionItem[];
  planStatus: PlanStatus;
  counts: SubscriptionCounts;
}) {
  const [items, setItems] = useState<SubscriptionItem[]>(initialItems);
  const [openGuideKey, setOpenGuideKey] = useState<string | null>(null);
  const [confirmStopKey, setConfirmStopKey] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isFree = planStatus === "free";
  const unverified = planStatus === "unverified";
  const locked = counts.lockedActive;

  const chargedAgainItems = items.filter((i) => i.status === "charged_again");
  const primaryItems = items.filter(
    (i) => i.status === "active" || i.status === "cancel_requested" || i.status === "charged_again",
  );
  const subscriptionItems = primaryItems.filter((i) => !isCommitmentOrTransfer(i.classification));
  const commitmentItems = primaryItems.filter((i) => isCommitmentOrTransfer(i.classification));
  const archivedItems = items.filter((i) => isStoppedStatus(i.status) || i.status === "verified_stopped");

  function toggleGuide(key: string) {
    setError("");
    setNotice("");
    setConfirmStopKey(null);
    setOpenGuideKey((prev) => (prev === key ? null : key));
  }

  function toggleStopConfirm(key: string) {
    setError("");
    setNotice("");
    setOpenGuideKey(null);
    setReason("");
    setConfirmStopKey((prev) => (prev === key ? null : key));
  }

  async function copyDraft(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2500);
    } catch {
      setError("Could not copy automatically. Select the draft text below to copy it manually.");
    }
  }

  async function markCancelStarted(sub: SubscriptionItem) {
    const key = itemKey(sub);
    if (busyKey) return;
    setBusyKey(key);
    setError("");
    setNotice("");
    try {
      const expectedEndDate = sub.expected_end_date ?? computeExpectedEndDate(sub.last_charged_at, sub.billing_cycle);
      const res = await fetch("/api/personal/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel_requested",
          subscriptionId: sub.id,
          merchantName: sub.match_name,
          billingCycle: sub.billing_cycle,
          amount: Number(sub.average_amount),
          currency: sub.currency,
          lastChargedAt: sub.last_charged_at,
          paymentRail: sub.payment_rail,
          expectedEndDate,
          classification: sub.classification,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Could not mark cancellation started.");
      }
      const data = (await res.json()) as { subscriptionId?: string; expectedEndDate?: string | null };
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) =>
          itemKey(item) === key
            ? {
                ...item,
                id: data.subscriptionId ?? item.id,
                status: "cancel_requested",
                cancel_requested_at: nowIso,
                expected_end_date: data.expectedEndDate ?? expectedEndDate,
                verified_stopped_at: null,
                charged_again_at: null,
              }
            : item,
        ),
      );
      setNotice(`Marked ${sub.display_name} as cancellation started. Upload future statements to verify it stops.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not mark cancellation started.");
    } finally {
      setBusyKey(null);
    }
  }

  async function confirmStopTracking(sub: SubscriptionItem) {
    const key = itemKey(sub);
    if (busyKey) return;
    setBusyKey(key);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/personal/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "stop_tracking",
          subscriptionId: sub.id,
          merchantName: sub.match_name,
          amount: Number(sub.average_amount),
          currency: sub.currency,
          lastChargedAt: sub.last_charged_at,
          paymentRail: sub.payment_rail,
          reason: reason.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Could not stop tracking this item.");
      const { subscriptionId } = (await res.json()) as { subscriptionId?: string };
      setItems((prev) =>
        prev.map((item) =>
          itemKey(item) === key ? { ...item, id: subscriptionId ?? item.id, status: "stopped_tracking" } : item,
        ),
      );
      setConfirmStopKey(null);
      setReason("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not stop tracking this item.");
    } finally {
      setBusyKey(null);
    }
  }

  async function restoreItem(item: SubscriptionItem) {
    if (!item.id || busyKey) return;
    const key = itemKey(item);
    setBusyKey(key);
    setError("");
    try {
      const res = await fetch("/api/personal/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId: item.id }),
      });
      if (!res.ok) throw new Error("Could not restore this item.");
      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id
            ? {
                ...x,
                status: "active",
                cancel_requested_at: null,
                expected_end_date: null,
                verified_stopped_at: null,
                charged_again_at: null,
              }
            : x,
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not restore this item.");
    } finally {
      setBusyKey(null);
    }
  }

  function renderCard(sub: SubscriptionItem, allowCancelGuide: boolean) {
    const key = itemKey(sub);
    const avg = Number(sub.average_amount || 0);
    const annual =
      sub.billing_cycle === "yearly" ? avg : sub.billing_cycle === "quarterly" ? avg * 4 : avg * 12;
    const isGuideOpen = openGuideKey === key;
    const isStopOpen = confirmStopKey === key;
    const statusMeta = statusPillMeta(sub.status);
    const isBusy = busyKey === key;
    const guide = allowCancelGuide ? getCancelGuide(sub.display_name, sub.payment_rail) : null;
    const draft = allowCancelGuide
      ? buildCancellationDraft({
          merchantName: sub.display_name,
          amount: sub.average_amount,
          currency: sub.currency,
          billingCycle: sub.billing_cycle,
          lastChargedAt: sub.last_charged_at,
        })
      : null;
    const mailtoHref = guide && draft ? buildCancellationMailto(guide, draft) : null;

    return (
      <article
        key={key}
        className="workspace-card"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 14,
          minWidth: 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <strong style={{ fontSize: 17, lineHeight: 1.25, minWidth: 0, overflowWrap: "anywhere" }}>
              {sub.display_name}
            </strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              {statusMeta && (
                <span className={statusMeta.className} style={PILL_STYLE}>
                  {statusMeta.label}
                </span>
              )}
              <span className="workspace-pill lemon" style={PILL_STYLE}>
                {sub.payment_rail}
              </span>
            </div>
          </div>

          <div className="display-font tabular-nums" style={{ fontSize: "clamp(1.75rem, 6vw, 2.1rem)", lineHeight: 1.05, marginBottom: 6 }}>
            {formatMoney(sub.average_amount, sub.currency)}
            <span style={{ fontSize: 13, fontFamily: "var(--font-sans)", fontWeight: 500, color: "var(--color-muted)" }}>
              {" "}
              / {sub.billing_cycle}
            </span>
          </div>

          <div className="tabular-nums" style={{ fontSize: 13, color: "var(--color-muted)" }}>
            Annualized: {formatMoney(annual.toFixed(2), sub.currency)} · Last charged: {sub.last_charged_at}
          </div>

          {sub.status === "cancel_requested" && sub.expected_end_date && (
            <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--color-muted)" }}>
              Cancellation marked started. Watching statements past{" "}
              <span className="tabular-nums">{sub.expected_end_date}</span> to verify it stops.
            </p>
          )}
          {sub.status === "charged_again" && (
            <p role="alert" style={{ margin: "8px 0 0", fontSize: 12, color: "#9a2a1e", fontWeight: 600 }}>
              A new debit appeared{sub.charged_again_at ? ` on ${sub.charged_again_at}` : ""} after cancellation started.
            </p>
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <hr className="dotted-rule" style={{ marginBottom: 12 }} />
          {isFree ? (
            <Link href="/upgrade" className="capsule-btn capsule-outline" style={{ width: "100%", minHeight: 44, fontSize: 13 }}>
              Upgrade to manage tracking
            </Link>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {allowCancelGuide && (
                <button
                  type="button"
                  onClick={() => toggleGuide(key)}
                  aria-expanded={isGuideOpen}
                  disabled={unverified || isBusy}
                  className={isGuideOpen ? "capsule-btn capsule-primary" : "capsule-btn capsule-outline"}
                  style={{ flex: "1 1 130px", minHeight: 44, fontSize: 13, whiteSpace: "nowrap" }}
                >
                  {isGuideOpen ? "Hide guide" : "How to cancel"}
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleStopConfirm(key)}
                aria-expanded={isStopOpen}
                disabled={unverified || isBusy}
                className="capsule-btn capsule-outline"
                style={{ flex: "1 1 120px", minHeight: 44, fontSize: 13, whiteSpace: "nowrap" }}
              >
                Stop tracking
              </button>
            </div>
          )}

          {isGuideOpen && guide && draft && mailtoHref && (
            <div
              className="workspace-well"
              style={{
                marginTop: 12,
                padding: 14,
                display: "flex",
                flexDirection: "column",
                gap: 10,
                fontSize: 13,
                minWidth: 0,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                <strong>
                  {guide.isRailFallback ? `Fallback guide: ${guide.merchant}` : `${guide.merchant} cancellation steps`}
                </strong>
                <span className="workspace-pill grey" style={PILL_STYLE}>
                  {methodLabel(guide.method)}
                </span>
              </div>

              <ol style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4 }}>
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>

              <p style={{ margin: 0, fontSize: 12, color: "var(--color-muted)" }}>
                <strong>Important:</strong> Bankverto does not cancel mandates directly with banks, UPI apps, or merchants.
              </p>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {guide.billingUrl && (
                  <a
                    href={guide.billingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="capsule-btn capsule-outline capsule-sm"
                    style={{ minHeight: 40, fontSize: 12 }}
                  >
                    Open billing page
                  </a>
                )}
                <a
                  href={mailtoHref}
                  className="capsule-btn capsule-outline capsule-sm"
                  style={{ minHeight: 40, fontSize: 12 }}
                >
                  Open email draft
                </a>
                <button
                  type="button"
                  onClick={() => void copyDraft(key, draft.text)}
                  className="capsule-btn capsule-outline capsule-sm"
                  style={{ minHeight: 40, fontSize: 12 }}
                >
                  {copiedKey === key ? "Copied draft" : "Copy draft"}
                </button>
              </div>

              <details style={{ fontSize: 12 }}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>Preview cancellation email draft</summary>
                <pre
                  style={{
                    margin: "8px 0 0",
                    padding: 10,
                    background: "#fff",
                    border: "1px solid var(--color-border, rgba(40,35,31,0.12))",
                    borderRadius: 8,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    fontFamily: "var(--font-sans)",
                    fontSize: 12,
                  }}
                >
                  {draft.text}
                </pre>
              </details>

              {sub.status !== "cancel_requested" && (
                <button
                  type="button"
                  onClick={() => void markCancelStarted(sub)}
                  disabled={isBusy || unverified}
                  className="capsule-btn capsule-primary"
                  style={{ width: "100%", minHeight: 44, fontSize: 13 }}
                >
                  {isBusy ? "Saving…" : "Mark cancellation started"}
                </button>
              )}
            </div>
          )}

          {isStopOpen && (
            <div
              className="workspace-well"
              style={{
                marginTop: 12,
                padding: 14,
                display: "flex",
                flexDirection: "column",
                gap: 10,
                fontSize: 13,
              }}
            >
              <p style={{ margin: 0 }}>
                Hide <strong>{sub.display_name}</strong> from your active list so it will not reappear on future uploads.{" "}
                <strong>This does not cancel anything with your bank, UPI app, or merchant.</strong>
              </p>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600 }}>
                Optional note
                <input
                  className="workspace-input"
                  style={{ marginTop: 6, fontSize: 16 }}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Cancelled in my UPI app"
                />
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button
                  type="button"
                  className="capsule-btn capsule-outline capsule-sm"
                  style={{ minHeight: 40, flex: "1 1 90px" }}
                  onClick={() => setConfirmStopKey(null)}
                  disabled={isBusy}
                >
                  Keep tracking
                </button>
                <button
                  type="button"
                  className="capsule-btn capsule-primary capsule-sm"
                  style={{ minHeight: 40, flex: "1 1 110px" }}
                  onClick={() => void confirmStopTracking(sub)}
                  disabled={isBusy}
                >
                  {isBusy ? "Saving…" : "Confirm hide"}
                </button>
              </div>
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
      <div
        className="workspace-card"
        style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}
      >
        <div>
          <span className="caldera-chip-lemon" style={{ marginBottom: 6 }}>
            Recurring detection &amp; assisted cancellation
          </span>
          <h1 className="caldera-compact-heading">Subscriptions</h1>
          {counts.totalActive > 0 && (
            <p className="tabular-nums" style={{ margin: "6px 0 0", fontSize: 13, color: "var(--color-muted)" }}>
              {locked > 0
                ? `Showing ${counts.visibleActive} of ${counts.totalActive} detected · ${locked} locked`
                : `${counts.totalActive} detected`}
            </p>
          )}
        </div>
        {isFree && locked > 0 && (
          <Link href="/upgrade" className="capsule-btn capsule-primary" style={{ minHeight: 44 }}>
            Unlock {locked} more {locked === 1 ? "subscription" : "subscriptions"}
          </Link>
        )}
      </div>

      {chargedAgainItems.length > 0 && (
        <div className="status-banner error" role="alert">
          <strong>Charged again after cancellation started:</strong>{" "}
          {chargedAgainItems.map((i) => i.display_name).join(", ")}. Check your bank, card SI, or UPI AutoPay app.
        </div>
      )}
      {error && (
        <div className="status-banner error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="status-banner" role="status">
          {notice}
        </div>
      )}
      {unverified && (
        <div className="status-banner" role="status">
          Your plan could not be verified, so the free limit is applied for now. Refresh to retry.
        </div>
      )}

      <section aria-labelledby="active-subscriptions-heading" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 id="active-subscriptions-heading" style={{ margin: 0, fontSize: 18 }}>
          Subscriptions &amp; recurring bills ({subscriptionItems.length})
        </h2>
        {subscriptionItems.length === 0 ? (
          <div className="workspace-card">
            <p style={{ margin: 0, color: "var(--color-muted)" }}>
              No active recurring subscriptions detected yet. Upload more monthly statements to detect mandates.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))", gap: 16 }}>
            {subscriptionItems.map((sub) => renderCard(sub, true))}
          </div>
        )}
      </section>

      {commitmentItems.length > 0 && (
        <section aria-labelledby="commitments-heading" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <h2 id="commitments-heading" style={{ margin: 0, fontSize: 18 }}>
              Commitments &amp; transfers ({commitmentItems.length})
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--color-muted)" }}>
              Loans, EMIs, and brokerage deposits are tracked separately so you are not prompted to cancel them.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))", gap: 16 }}>
            {commitmentItems.map((sub) => renderCard(sub, false))}
          </div>
        </section>
      )}

      {archivedItems.length > 0 && (
        <div className="workspace-card">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontWeight: 700,
              fontSize: 15,
              padding: 0,
              minHeight: 44,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span>Stopped tracking &amp; verified stopped ({archivedItems.length})</span>
            <span>{showArchived ? "▾" : "▸"}</span>
          </button>
          {showArchived && (
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              {archivedItems.map((item) => {
                const meta = statusPillMeta(item.status) ?? { label: "Hidden", className: "workspace-pill grey" };
                return (
                  <div
                    key={itemKey(item)}
                    className="workspace-well"
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <strong style={{ overflowWrap: "anywhere" }}>{item.display_name}</strong>
                      <span className={meta.className} style={PILL_STYLE}>
                        {meta.label}
                      </span>
                    </div>
                    {item.id && !isFree && (
                      <button
                        type="button"
                        onClick={() => void restoreItem(item)}
                        disabled={busyKey === itemKey(item)}
                        className="capsule-btn capsule-outline capsule-sm"
                        style={{ minHeight: 40 }}
                      >
                        Restore
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
