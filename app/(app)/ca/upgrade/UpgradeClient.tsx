"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import type { CAUpgradeTier } from "@/lib/ca-plan-catalog";

const PAYG_PACKS = [
  { code: "pages_500", label: "500 Page Pack", price: "₹750", rate: "₹1.50 / page" },
  { code: "pages_2000", label: "2,000 Page Pack", price: "₹2,400", rate: "₹1.20 / page (Save 20%)" },
  { code: "pages_5000", label: "5,000 Page Pack", price: "₹4,500", rate: "₹0.90 / page (Save 40%)" },
];

export default function UpgradeClient({
  tiers,
  initialWorkspaceId,
}: {
  tiers: CAUpgradeTier[];
  initialWorkspaceId?: string;
}) {
  const router = useRouter();
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function resolveWorkspaceId(): Promise<string> {
    const requested =
      (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("workspaceId") : null) ||
      initialWorkspaceId ||
      "";
    const wsRes = await fetch("/api/ca/workspaces", { cache: "no-store" });
    const wsData = await wsRes.json().catch(() => ({}));
    const list: { workspace_id: string }[] = Array.isArray(wsData.workspaces) ? wsData.workspaces : [];
    if (requested) {
      const match = list.find((w) => w.workspace_id === requested);
      if (!match) throw new Error("Selected CA workspace could not be verified. Open Upgrade from that practice.");
      return match.workspace_id;
    }
    const first = list[0]?.workspace_id;
    if (!first) throw new Error("Create a CA workspace first.");
    return first;
  }

  async function subscribe(tier: CAUpgradeTier) {
    if (busy) return;
    const planCode = interval === "yearly" ? tier.annualCode : tier.code;
    setBusy(planCode);
    setError("");
    setMessage("");
    try {
      const workspaceId = await resolveWorkspaceId();

      const res = await fetch("/api/billing/create-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": `bv_ca_${planCode}_${crypto.randomUUID()}` },
        body: JSON.stringify({ planCode, workspaceId, currency: "INR" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start CA checkout.");

      const RazorpayCtor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      if (!RazorpayCtor) throw new Error("Razorpay checkout script is loading. Try again.");

      const rzp = new RazorpayCtor({
        key: data.keyId,
        subscription_id: data.subscriptionId,
        name: "Bankverto CA",
        description: `${tier.name} (${interval})`,
        handler: async (resp: Record<string, string>) => {
          const verify = await fetch("/api/billing/verify-checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: "subscription",
              subscriptionId: resp.razorpay_subscription_id || data.subscriptionId,
              paymentId: resp.razorpay_payment_id,
              signature: resp.razorpay_signature,
            }),
          });
          if (verify.ok) {
            const verifyData = (await verify.json().catch(() => ({}))) as { activated?: boolean };
            setMessage(
              verifyData.activated
                ? `${tier.name} activated! Your workspace allowance is ready.`
                : `${tier.name} payment received; activation confirmation is in progress.`,
            );
            router.refresh();
          } else {
            setError("Payment received; activation confirmation is pending.");
          }
        },
      });
      rzp.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed.");
    } finally {
      setBusy(null);
    }
  }

  async function buyPaygPack(pack: (typeof PAYG_PACKS)[number]) {
    if (busy) return;
    setBusy(pack.code);
    setError("");
    setMessage("");
    try {
      const workspaceId = await resolveWorkspaceId();

      const res = await fetch(`/api/billing/create-payg-order?workspaceId=${encodeURIComponent(workspaceId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": `bv_payg_${pack.code}_${crypto.randomUUID()}` },
        body: JSON.stringify({ packCode: pack.code, currency: "INR" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start PAYG checkout.");

      const RazorpayCtor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      if (!RazorpayCtor) throw new Error("Razorpay checkout script is loading. Try again.");

      const rzp = new RazorpayCtor({
        key: data.keyId,
        order_id: data.orderId,
        name: "Bankverto CA",
        description: pack.label,
        handler: async (resp: Record<string, string>) => {
          const verify = await fetch("/api/billing/verify-checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: "order",
              orderId: resp.razorpay_order_id || data.orderId,
              paymentId: resp.razorpay_payment_id,
              signature: resp.razorpay_signature,
            }),
          });
          if (verify.ok) {
            const verifyData = (await verify.json().catch(() => ({}))) as { activated?: boolean };
            setMessage(
              verifyData.activated
                ? `${pack.label} added to your CA workspace!`
                : `${pack.label} payment received; page pack credit confirmation is in progress.`,
            );
            router.refresh();
          } else {
            setError("Payment received; page pack credit confirmation is pending.");
          }
        },
      });
      rzp.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : "PAYG checkout failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <div className="workspace-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <span className="caldera-chip-violet" style={{ marginBottom: 6 }}>
            CA Practice Plans &amp; PAYG Packs
          </span>
          <h1 className="caldera-compact-heading">Upgrade CA Workspace</h1>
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
              background: interval === "yearly" ? "var(--color-violet)" : "transparent",
              color: interval === "yearly" ? "var(--color-paper)" : "var(--color-ink)",
            }}
          >
            Annual (2 Months Free)
          </button>
        </div>
      </div>

      {message && (
        <div className="status-banner ok" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <span>{message}</span>
          <Link href="/ca/clients" className="capsule-btn capsule-secondary" style={{ height: 34, padding: "0 14px", fontSize: 13 }}>
            Return to statements →
          </Link>
        </div>
      )}
      {interval === "yearly" && (
        <div className="status warn" role="status">
          Annual plans above ₹15,000 are not eligible for UPI AutoPay; use a card or other supported mandate at checkout.
        </div>
      )}
      {error && <div className="status-banner error">{error}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
        {tiers.length === 0 && <div className="status-banner error">Plans are temporarily unavailable. Retry shortly.</div>}
        {tiers.map((tier) => (
          <div
            key={tier.code}
            className={tier.featured ? "caldera-panel-violet" : "workspace-card"}
            style={{ borderRadius: 24, padding: 28, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 20 }}
          >
            <div>
              <h2 className="display-font" style={{ fontSize: 32, margin: "0 0 8px" }}>
                {tier.name}
              </h2>
              <div className="display-font tabular-nums" style={{ fontSize: 44, lineHeight: 1, marginBottom: 16 }}>
                {(interval === "yearly" ? tier.yearly : tier.monthly) ?? "Contact us"}
              </div>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {tier.features.map((f) => (
                  <li key={f} style={{ padding: "8px 0", borderTop: "1.5px dotted rgba(7,6,7,0.2)", fontSize: 14 }}>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void subscribe(tier)}
              className={`capsule-btn ${tier.featured ? "capsule-paper" : "capsule-primary"}`}
            >
              {busy ? "Starting Checkout…" : `Choose ${tier.name}`}
            </button>
          </div>
        ))}
      </div>

      {/* 3 PAYG Page Packs */}
      <div className="workspace-card">
        <h2 className="display-font" style={{ fontSize: 28, margin: "0 0 12px" }}>
          Pay-As-You-Go Page Packs (12-Month Validity)
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
          {PAYG_PACKS.map((pack) => (
            <div key={pack.code} style={{ background: "var(--color-canvas)", borderRadius: 18, padding: 18, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
              <div>
                <div style={{ fontWeight: 700 }}>{pack.label}</div>
                <div className="display-font tabular-nums" style={{ fontSize: 32, color: "var(--color-orange)" }}>
                  {pack.price}
                </div>
                <div style={{ fontSize: 13, color: "var(--color-muted)" }}>{pack.rate}</div>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void buyPaygPack(pack)}
                className="capsule-btn capsule-secondary"
              >
                {busy === pack.code ? "Starting…" : "Buy Pack"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
