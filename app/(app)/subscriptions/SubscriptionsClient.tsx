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

// Pills use .sub-pill class (white-space: nowrap; flex-shrink: 0;)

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
      <article key={key} className="workspace-card sub-card">
        <div className="sub-card-top">
          <div className="sub-card-head">
            <strong className="sub-card-name">
              {sub.display_name}
            </strong>
            <div className="sub-card-pills">
              {statusMeta && (
                <span className={`${statusMeta.className} sub-pill`}>
                  {statusMeta.label}
                </span>
              )}
              <span className="workspace-pill lemon sub-pill">
                {sub.payment_rail}
              </span>
            </div>
          </div>

          <div className="display-font tabular-nums sub-amount">
            {formatMoney(sub.average_amount, sub.currency)}
            <span className="sub-cycle">
              {" "}
              / {sub.billing_cycle}
            </span>
          </div>

          <div className="tabular-nums sub-meta">
            Annualized: {formatMoney(annual.toFixed(2), sub.currency)} · Last charged: {sub.last_charged_at}
          </div>

          {sub.status === "cancel_requested" && sub.expected_end_date && (
            <p className="sub-note">
              Cancellation marked started. Watching statements past{" "}
              <span className="tabular-nums">{sub.expected_end_date}</span> to verify it stops.
            </p>
          )}
          {sub.status === "charged_again" && (
            <p role="alert" className="sub-alert">
              A new debit appeared{sub.charged_again_at ? ` on ${sub.charged_again_at}` : ""} after cancellation started.
            </p>
          )}
        </div>

        <div className="sub-card-top">
          <hr className="dotted-rule" style={{ marginBottom: 12 }} />
          {isFree ? (
            <Link href="/upgrade" className="capsule-btn capsule-outline sub-btn-full">
              Upgrade to manage tracking
            </Link>
          ) : (
            <div className="sub-card-actions">
              {allowCancelGuide && (
                <button
                  type="button"
                  onClick={() => toggleGuide(key)}
                  aria-expanded={isGuideOpen}
                  disabled={unverified || isBusy}
                  className={isGuideOpen ? "capsule-btn capsule-primary sub-card-action" : "capsule-btn capsule-outline sub-card-action"}
                >
                  {isGuideOpen ? "Hide guide" : "How to cancel"}
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleStopConfirm(key)}
                aria-expanded={isStopOpen}
                disabled={unverified || isBusy}
                className="capsule-btn capsule-outline sub-card-action"
              >
                Stop tracking
              </button>
            </div>
          )}

          {isGuideOpen && guide && draft && mailtoHref && (
            <div className="workspace-well sub-panel">
              <div className="sub-panel-head">
                <strong>
                  {guide.isRailFallback ? `Fallback guide: ${guide.merchant}` : `${guide.merchant} cancellation steps`}
                </strong>
                <span className="workspace-pill grey sub-pill">
                  {methodLabel(guide.method)}
                </span>
              </div>

              <ol className="sub-steps">
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>

              <p className="sub-note">
                <strong>Important:</strong> Bankverto does not cancel mandates directly with banks, UPI apps, or merchants.
              </p>

              <div className="sub-btn-row">
                {guide.billingUrl && (
                  <a
                    href={guide.billingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="capsule-btn capsule-outline capsule-sm sub-btn-sm"
                  >
                    Open billing page
                  </a>
                )}
                <a
                  href={mailtoHref}
                  className="capsule-btn capsule-outline capsule-sm sub-btn-sm"
                >
                  Open email draft
                </a>
                <button
                  type="button"
                  onClick={() => void copyDraft(key, draft.text)}
                  className="capsule-btn capsule-outline capsule-sm sub-btn-sm"
                >
                  {copiedKey === key ? "Copied draft" : "Copy draft"}
                </button>
              </div>

              <details className="sub-draft-preview">
                <summary>Preview cancellation email draft</summary>
                <pre className="sub-draft-pre">
                  {draft.text}
                </pre>
              </details>

              {sub.status !== "cancel_requested" && (
                <button
                  type="button"
                  onClick={() => void markCancelStarted(sub)}
                  disabled={isBusy || unverified}
                  className="capsule-btn capsule-primary sub-btn-full"
                >
                  {isBusy ? "Saving…" : "Mark cancellation started"}
                </button>
              )}
            </div>
          )}

          {isStopOpen && (
            <div className="workspace-well sub-panel">
              <p className="sub-note">
                Hide <strong>{sub.display_name}</strong> from your active list so it will not reappear on future uploads.{" "}
                <strong>This does not cancel anything with your bank, UPI app, or merchant.</strong>
              </p>
              <label className="sub-label">
                Optional note
                <input
                  className="workspace-input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Cancelled in my UPI app"
                />
              </label>
              <div className="sub-btn-row">
                <button
                  type="button"
                  className="capsule-btn capsule-outline capsule-sm sub-btn-half"
                  onClick={() => setConfirmStopKey(null)}
                  disabled={isBusy}
                >
                  Keep tracking
                </button>
                <button
                  type="button"
                  className="capsule-btn capsule-primary capsule-sm sub-btn-half"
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
    <div className="sub-stack">
      <div className="workspace-card sub-header">
        <div>
          <span className="caldera-chip-lemon" style={{ marginBottom: 6 }}>
            Recurring detection &amp; assisted cancellation
          </span>
          <h1 className="caldera-compact-heading">Subscriptions</h1>
          {counts.totalActive > 0 && (
            <p className="tabular-nums sub-header-count">
              {locked > 0
                ? `Showing ${counts.visibleActive} of ${counts.totalActive} detected · ${locked} locked`
                : `${counts.totalActive} detected`}
            </p>
          )}
        </div>
        {isFree && locked > 0 && (
          <Link href="/upgrade" className="capsule-btn capsule-primary" style={{ minHeight: 44 }}>
            Upgrade to view {locked} more {locked === 1 ? "subscription" : "subscriptions"}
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

      <section aria-labelledby="active-subscriptions-heading" className="sub-section">
        <h2 id="active-subscriptions-heading" className="sub-section-title">
          Subscriptions &amp; recurring bills ({subscriptionItems.length})
        </h2>
        {subscriptionItems.length === 0 ? (
          <div className="workspace-card">
            <p className="sub-meta" style={{ margin: 0 }}>
              No active recurring subscriptions detected yet. Upload more monthly statements to detect mandates.
            </p>
          </div>
        ) : (
          <div className="sub-grid">
            {subscriptionItems.map((sub) => renderCard(sub, true))}
          </div>
        )}
      </section>

      {commitmentItems.length > 0 && (
        <section aria-labelledby="commitments-heading" className="sub-section">
          <div>
            <h2 id="commitments-heading" className="sub-section-title">
              Commitments &amp; transfers ({commitmentItems.length})
            </h2>
            <p className="sub-section-desc">
              Loans, EMIs, and brokerage deposits are tracked separately so you are not prompted to cancel them.
            </p>
          </div>
          <div className="sub-grid">
            {commitmentItems.map((sub) => renderCard(sub, false))}
          </div>
        </section>
      )}

      {archivedItems.length > 0 && (
        <div className="workspace-card">
          <button
            type="button"
            className="sub-archived-toggle"
            onClick={() => setShowArchived((v) => !v)}
          >
            <span>Stopped tracking &amp; verified stopped ({archivedItems.length})</span>
            <span>{showArchived ? "▾" : "▸"}</span>
          </button>
          {showArchived && (
            <div className="sub-archived-list">
              {archivedItems.map((item) => {
                const meta = statusPillMeta(item.status) ?? { label: "Hidden", className: "workspace-pill grey" };
                return (
                  <div key={itemKey(item)} className="workspace-well sub-archived-row">
                    <div className="sub-archived-info">
                      <strong>{item.display_name}</strong>
                      <span className={`${meta.className} sub-pill`}>
                        {meta.label}
                      </span>
                    </div>
                    {item.id && !isFree && (
                      <button
                        type="button"
                        onClick={() => void restoreItem(item)}
                        disabled={busyKey === itemKey(item)}
                        className="capsule-btn capsule-outline capsule-sm sub-btn-sm"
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
