"use client";
import { useState } from "react";
import Script from "next/script";

const PERSONAL_TIERS = [
  {
    code: "personal_free",
    annualCode: "personal_free",
    name: "Free",
    monthly: "₹0",
    yearly: "₹0",
    features: ["15 pages / month", "10 pages max / file", "1 bank account", "Top 3 subscriptions", "Clean CSV export"],
  },
  {
    code: "personal_plus",
    annualCode: "personal_plus_annual",
    name: "Personal Plus",
    monthly: "₹199/mo",
    yearly: "₹1,999/yr",
    featured: true,
    features: ["150 pages / month", "60 pages max / file", "Up to 4 bank accounts", "Unlimited subscriptions + 1-click Revoke", "CSV + Excel (.xlsx)"],
  },
  {
    code: "personal_pro",
    annualCode: "personal_pro_annual",
    name: "Personal Pro",
    monthly: "₹399/mo",
    yearly: "₹3,999/yr",
    features: ["500 pages / month", "300 pages max / file", "Unlimited bank accounts", "Unlimited subscriptions + leakage summary", "CSV + Multi-Tab Excel + ITR Pack"],
  },
];

export default function PersonalUpgradePage() {
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function startCheckout(tier: (typeof PERSONAL_TIERS)[number]) {
    if (tier.code === "personal_free" || busyCode) return;
    const planCode = interval === "yearly" ? tier.annualCode : tier.code;
    setBusyCode(planCode);
    setError("");
    setMessage("");
    try {
      const idempotencyKey = `bv_${planCode}_${crypto.randomUUID()}`;
      const res = await fetch("/api/billing/create-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ planCode, currency: "INR" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start checkout.");

      const RazorpayCtor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      if (!RazorpayCtor) throw new Error("Razorpay checkout script is loading. Try again.");

      const rzp = new RazorpayCtor({
        key: data.keyId,
        subscription_id: data.subscriptionId,
        name: "Bankverto",
        description: `${tier.name} (${interval})`,
        handler: async (resp: Record<string, string>) => {
          const verify = await fetch("/api/billing/verify-checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: "subscription",
              localSubscriptionId: data.localSubscriptionId,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_subscription_id: resp.razorpay_subscription_id,
              razorpay_signature: resp.razorpay_signature,
            }),
          });
          if (verify.ok) setMessage(`${tier.name} activated!`);
          else setError("Payment received; activation confirmation is pending.");
        },
      });
      rzp.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed.");
    } finally {
      setBusyCode(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <div className="workspace-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <span className="caldera-chip-lemon" style={{ marginBottom: 6 }}>
            Personal Finance Plans
          </span>
          <h1 className="caldera-compact-heading">Upgrade Personal Plan</h1>
        </div>
        <div style={{ display: "inline-flex", background: "var(--color-canvas)", borderRadius: 800, padding: 4 }}>
          <button
            type="button"
            onClick={() => setInterval("monthly")}
            className="capsule-btn"
            style={{
              height: 36,
              padding: "4px 16px",
              fontSize: 13,
              background: interval === "monthly" ? "var(--color-ink)" : "transparent",
              color: interval === "monthly" ? "var(--color-paper)" : "var(--color-ink)",
            }}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setInterval("yearly")}
            className="capsule-btn"
            style={{
              height: 36,
              padding: "4px 16px",
              fontSize: 13,
              background: interval === "yearly" ? "var(--color-orange)" : "transparent",
              color: interval === "yearly" ? "var(--color-paper)" : "var(--color-ink)",
            }}
          >
            Annual (2 Months Free)
          </button>
        </div>
      </div>

      {message && <div className="status-banner ok">{message}</div>}
      {error && <div className="status-banner error">{error}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
        {PERSONAL_TIERS.map((tier) => (
          <div
            key={tier.code}
            className={tier.featured ? "caldera-panel-orange" : "workspace-card"}
            style={{
              borderRadius: 24,
              padding: 28,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 20,
            }}
          >
            <div>
              <h2 className="display-font" style={{ fontSize: 32, margin: "0 0 8px" }}>
                {tier.name}
              </h2>
              <div className="display-font tabular-nums" style={{ fontSize: 44, lineHeight: 1, marginBottom: 16 }}>
                {interval === "yearly" ? tier.yearly : tier.monthly}
              </div>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {tier.features.map((f) => (
                  <li key={f} style={{ padding: "8px 0", borderTop: "1.5px dotted rgba(7,6,7,0.2)", fontSize: 14 }}>
                    {f}
                  </li>
                ))}
              </ul>
            </div>

            {tier.code === "personal_free" ? (
              <span className="workspace-pill grey" style={{ alignSelf: "flex-start" }}>
                Default Free Tier
              </span>
            ) : (
              <button
                type="button"
                disabled={busyCode !== null}
                onClick={() => void startCheckout(tier)}
                className={`capsule-btn ${tier.featured ? "capsule-paper" : "capsule-primary"}`}
              >
                {busyCode ? "Starting Checkout…" : `Upgrade to ${tier.name}`}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
