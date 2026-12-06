"use client";
import { useState } from "react";
import Link from "next/link";
import { formatCurrencyDecimal } from "@/lib/decimal-format";

export type SubscriptionItem = {
  id: string | null;
  display_name: string;
  billing_cycle: string;
  average_amount: string;
  currency: string;
  payment_rail: string;
  last_charged_at: string;
  next_expected_at: string | null;
  status: "active" | "revoked" | "cancelled";
};

function railInstructions(rail: string) {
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
  planCode,
}: {
  initialItems: SubscriptionItem[];
  planCode: string;
}) {
  const [items, setItems] = useState<SubscriptionItem[]>(initialItems);
  const [modalTarget, setModalTarget] = useState<SubscriptionItem | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [showRevoked, setShowRevoked] = useState(false);
  const [error, setError] = useState("");

  const isFree = planCode === "personal_free";
  const activeItems = items.filter((i) => i.status === "active");
  const visibleActive = isFree ? activeItems.slice(0, 3) : activeItems;
  const revokedItems = items.filter((i) => i.status === "revoked" || i.status === "cancelled");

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
          merchantName: modalTarget.display_name,
          amount: Number(modalTarget.average_amount),
          currency: modalTarget.currency,
          lastChargedAt: modalTarget.last_charged_at,
          paymentRail: modalTarget.payment_rail,
          reason: reason.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Could not revoke subscription.");
      setItems((prev) =>
        prev.map((item) =>
          item.display_name === modalTarget.display_name ? { ...item, status: "revoked" } : item,
        ),
      );
      setModalTarget(null);
      setReason("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not revoke subscription.");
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
            Recurring Detection &amp; 1-Click Revoke
          </span>
          <h1 className="caldera-compact-heading">Subscriptions</h1>
        </div>
        {isFree && activeItems.length > 3 && (
          <Link href="/upgrade" className="capsule-btn capsule-primary">
            Unlock All {activeItems.length} + 1-Click Revoke
          </Link>
        )}
      </div>

      {error && <div className="status-banner error">{error}</div>}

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
                    {formatCurrencyDecimal(sub.average_amount, sub.currency)}
                    <span style={{ fontSize: 14, fontFamily: "var(--font-sans)", fontWeight: 500, color: "var(--color-muted)" }}>
                      {" "}
                      / {sub.billing_cycle}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: "var(--color-muted)" }}>
                    Annualized: {formatCurrencyDecimal(annual.toFixed(2), sub.currency)} · Last charged: {sub.last_charged_at}
                  </div>
                </div>

                <div>
                  <hr className="dotted-rule" style={{ marginBottom: 12 }} />
                  {isFree ? (
                    <Link href="/upgrade" className="capsule-btn capsule-outline" style={{ width: "100%", height: 40, fontSize: 13 }}>
                      Upgrade to Revoke &amp; Suppress
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setModalTarget(sub)}
                      className="capsule-btn capsule-outline"
                      style={{ width: "100%", height: 40, fontSize: 13 }}
                    >
                      Revoke / Stop Tracking
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Revoked / Ignored Drawer */}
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
            <span>Revoked / Ignored ({revokedItems.length})</span>
            <span>{showRevoked ? "▾" : "▸"}</span>
          </button>
          {showRevoked && (
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
              {revokedItems.map((item) => (
                <div
                  key={item.display_name}
                  style={{
                    padding: "10px 14px",
                    borderRadius: 14,
                    background: "var(--color-canvas)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <strong>{item.display_name}</strong>{" "}
                    <span className="workspace-pill grey">Suppressed</span>
                  </div>
                  {item.id && (
                    <button
                      type="button"
                      onClick={() => void restoreItem(item)}
                      className="capsule-btn capsule-outline"
                      style={{ height: 34, padding: "4px 12px", fontSize: 12 }}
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

      {/* Revoke / Cancel Confirmation Modal */}
      {modalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(7,6,7,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            zIndex: 60,
          }}
        >
          <div className="caldera-panel-cream" style={{ maxWidth: 500, width: "100%", padding: 32 }}>
            <h2 className="caldera-compact-heading" style={{ marginBottom: 10 }}>
              Revoke {modalTarget.display_name}?
            </h2>
            <p style={{ fontSize: 14, marginBottom: 14 }}>
              This moves <strong>{modalTarget.display_name}</strong> to Revoked / Ignored and suppresses it from re-triggering on future statement uploads.
            </p>
            <div
              style={{
                background: "var(--color-label-lemon)",
                borderRadius: 16,
                padding: 14,
                fontSize: 13,
                marginBottom: 16,
              }}
            >
              <strong>Cancel Mandate Checklist ({modalTarget.payment_rail}):</strong>
              <br />
              {railInstructions(modalTarget.payment_rail)}
            </div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 16 }}>
              Optional reason
              <input
                className="workspace-input"
                style={{ marginTop: 6 }}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Cancelled UPI Autopay mandate"
              />
            </label>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" className="capsule-btn capsule-outline" onClick={() => setModalTarget(null)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="capsule-btn capsule-primary" onClick={() => void confirmRevoke()} disabled={busy}>
                {busy ? "Revoking…" : "Revoke & Stop Tracking"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
