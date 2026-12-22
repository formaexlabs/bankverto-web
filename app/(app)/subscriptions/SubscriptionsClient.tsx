"use client";
import { useState } from "react";
import Link from "next/link";

export type SubscriptionItem = {
  id: string | null;
  display_name: string;
  /** Original counterparty name; used for matching/suppression so it stays stable when display_name is expanded. */
  match_name: string;
  billing_cycle: string;
  average_amount: string;
  currency: string;
  payment_rail: string;
  last_charged_at: string;
  next_expected_at: string | null;
  status: "active" | "revoked" | "cancelled";
};

export type PlanStatus = "paid" | "free" | "unverified";

export type SubscriptionCounts = {
  totalActive: number;
  visibleActive: number;
  lockedActive: number;
};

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
  // Pass decimal strings through untouched so long values are not rounded by binary floats.
  return formatter.format((typeof value === "string" ? value : numeric) as number);
}

function railInstructions(rail: string) {
  if (/brokerage/i.test(rail)) {
    return "This looks like money sent to a brokerage account, not a mandate, so there is nothing to cancel with your bank. Stopping tracking only hides it here.";
  }
  if (/upi/i.test(rail)) {
    return "Open GPay / PhonePe / Paytm → Autopay / Mandates → Select this merchant → Tap Revoke Autopay Mandate.";
  }
  if (/nach|mandate/i.test(rail)) {
    return "Log into your bank NetBanking → e-Mandates / NACH → Select mandate → Cancel Standing Instruction.";
  }
  return "Visit sihub.in (or your card issuer's Standing Instructions portal) → Select recurring e-mandate → Cancel.";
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
  const [modalTarget, setModalTarget] = useState<SubscriptionItem | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [showRevoked, setShowRevoked] = useState(false);
  const [error, setError] = useState("");

  const isFree = planStatus === "free";
  const unverified = planStatus === "unverified";
  const visibleActive = items.filter((i) => i.status === "active");
  const revokedItems = items.filter((i) => i.status === "revoked" || i.status === "cancelled");
  const locked = counts.lockedActive;

  async function confirmRevoke() {
    if (!modalTarget || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/personal/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscriptionId: modalTarget.id,
          merchantName: modalTarget.match_name,
          amount: Number(modalTarget.average_amount),
          currency: modalTarget.currency,
          lastChargedAt: modalTarget.last_charged_at,
          paymentRail: modalTarget.payment_rail,
          reason: reason.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Could not stop tracking this subscription.");
      // A newly stored row needs its ID so that Restore works without a reload.
      const { subscriptionId } = (await res.json()) as { subscriptionId?: string };
      setItems((prev) =>
        prev.map((item) =>
          item.display_name === modalTarget.display_name ? { ...item, id: subscriptionId ?? item.id, status: "revoked" } : item,
        ),
      );
      setModalTarget(null);
      setReason("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not stop tracking this subscription.");
    } finally {
      setBusy(false);
    }
  }

  async function restoreItem(item: SubscriptionItem) {
    if (!item.id || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/personal/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId: item.id }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: "active" } : x)));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        className="workspace-card"
        style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}
      >
        <div>
          <span className="caldera-chip-lemon" style={{ marginBottom: 6 }}>
            Recurring detection &amp; tracking controls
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
          <Link href="/upgrade" className="capsule-btn capsule-primary">
            Unlock {locked} more {locked === 1 ? "subscription" : "subscriptions"}
          </Link>
        )}
      </div>

      {error && <div className="status-banner error">{error}</div>}
      {unverified && (
        <div className="status-banner" role="status">
          Your plan could not be verified, so the free limit is applied for now. Refresh to retry.
        </div>
      )}

      {visibleActive.length === 0 ? (
        <div className="workspace-card">
          <p style={{ margin: 0, color: "var(--color-muted)" }}>
            No active recurring subscriptions detected yet. Upload more monthly statements to detect mandates.
          </p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 16 }}>
          {visibleActive.map((sub) => {
            const avg = Number(sub.average_amount || 0);
            const annual =
              sub.billing_cycle === "yearly"
                ? avg
                : sub.billing_cycle === "quarterly"
                  ? avg * 4
                  : avg * 12;
            return (
              <div
                key={sub.display_name + sub.currency}
                className="workspace-card"
                style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 16 }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <strong style={{ fontSize: 18 }}>{sub.display_name}</strong>
                    <span className="workspace-pill lemon">{sub.payment_rail}</span>
                  </div>
                  <div className="display-font tabular-nums" style={{ fontSize: 36, lineHeight: 1, marginBottom: 6 }}>
                    {formatMoney(sub.average_amount, sub.currency)}
                    <span style={{ fontSize: 14, fontFamily: "var(--font-sans)", fontWeight: 500, color: "var(--color-muted)" }}>
                      {" "}
                      / {sub.billing_cycle}
                    </span>
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 13, color: "var(--color-muted)" }}>
                    Annualized: {formatMoney(annual.toFixed(2), sub.currency)} · Last charged: {sub.last_charged_at}
                  </div>
                </div>

                <div>
                  <hr className="dotted-rule" style={{ marginBottom: 12 }} />
                  {isFree ? (
                    <Link href="/upgrade" className="capsule-btn capsule-outline" style={{ width: "100%", height: 40, fontSize: 13 }}>
                      Upgrade to manage tracking
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setModalTarget(sub)}
                      disabled={unverified}
                      className="capsule-btn capsule-outline"
                      style={{ width: "100%", height: 40, fontSize: 13 }}
                    >
                      Stop tracking
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Stopped-tracking drawer */}
      {revokedItems.length > 0 && (
        <div className="workspace-card">
          <button
            type="button"
            onClick={() => setShowRevoked((v) => !v)}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontWeight: 700,
              fontSize: 15,
              padding: 0,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span>Stopped tracking ({revokedItems.length})</span>
            <span>{showRevoked ? "▾" : "▸"}</span>
          </button>
          {showRevoked && (
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
              {revokedItems.map((item) => (
                <div
                  key={item.display_name}
                  className="workspace-well"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div>
                    <strong>{item.display_name}</strong>{" "}
                    <span className="workspace-pill grey">Hidden</span>
                  </div>
                  {item.id && !isFree && (
                    <button
                      type="button"
                      onClick={() => void restoreItem(item)}
                      className="capsule-btn capsule-outline capsule-sm"
                    >
                      Restore
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Stop-tracking confirmation modal */}
      {modalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stop-tracking-title"
          className="workspace-modal-backdrop"
        >
          <div className="caldera-panel-cream" style={{ maxWidth: 500, width: "100%", padding: 32 }}>
            <h2 id="stop-tracking-title" className="caldera-compact-heading" style={{ marginBottom: 10 }}>
              Stop tracking {modalTarget.display_name}?
            </h2>
            <p style={{ fontSize: 14, marginBottom: 14 }}>
              This hides <strong>{modalTarget.display_name}</strong> from your active list and keeps it from reappearing when you upload future statements.{" "}
              <strong>It does not cancel anything with your bank, UPI app or the merchant.</strong> You can restore it later.
            </p>
            <div
              style={{
                background: "var(--color-label-lemon)",
                borderRadius: "var(--radius-input)",
                padding: 14,
                fontSize: 13,
                marginBottom: 16,
              }}
            >
              <strong>To cancel the mandate yourself ({modalTarget.payment_rail}):</strong>
              <br />
              {railInstructions(modalTarget.payment_rail)}
            </div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 16 }}>
              Optional note
              <input
                className="workspace-input"
                style={{ marginTop: 6 }}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Cancelled the mandate in my UPI app"
              />
            </label>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" className="capsule-btn capsule-outline" onClick={() => setModalTarget(null)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="capsule-btn capsule-primary" onClick={() => void confirmRevoke()} disabled={busy}>
                {busy ? "Saving…" : "Stop tracking"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
