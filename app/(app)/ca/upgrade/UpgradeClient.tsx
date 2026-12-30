"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { SPRING_MICRO } from "@/lib/motion";
import { loadRazorpayCheckout } from "@/lib/razorpay-checkout";
import {
  formatInrFromPaise,
  formatRatePerPage,
  type CatalogPackRow,
  type PaygBalanceSummary,
} from "@/lib/billing-catalog";
import type { CAUpgradeTier } from "@/lib/ca-plan-catalog";

function formatExpiryDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function UpgradeClient({
  tiers,
  packs,
  paygBalance,
  initialWorkspaceId,
}: {
  tiers: CAUpgradeTier[];
  packs: CatalogPackRow[];
  paygBalance?: PaygBalanceSummary;
  initialWorkspaceId?: string;
}) {
  const router = useRouter();
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [paygMessage, setPaygMessage] = useState("");
  const [paygError, setPaygError] = useState("");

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
    let modalOpened = false;
    try {
      const workspaceId = await resolveWorkspaceId();
      await loadRazorpayCheckout();

      const res = await fetch("/api/billing/create-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": `bv_ca_${planCode}_${crypto.randomUUID()}` },
        body: JSON.stringify({ planCode, workspaceId, currency: "INR" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start CA checkout.");

      const RazorpayCtor = (window as unknown as {
        Razorpay?: new (opts: Record<string, unknown>) => {
          open: () => void;
          on: (event: string, cb: (resp?: { error?: { description?: string } }) => void) => void;
        };
      }).Razorpay;
      if (!RazorpayCtor) throw new Error("Payment checkout is unavailable. Please retry.");

      const rzp = new RazorpayCtor({
        key: data.keyId,
        subscription_id: data.subscriptionId,
        name: "Bankverto CA",
        description: `${tier.name} (${interval})`,
        modal: {
          ondismiss: () => {
            setBusy(null);
            router.refresh();
          },
        },
        handler: async (resp: Record<string, string>) => {
          try {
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
            const verifyData = (await verify.json().catch(() => ({}))) as { activated?: boolean; error?: string };
            if (verify.ok) {
              setMessage(
                verifyData.activated
                  ? `${tier.name} is active. Your workspace allowance is ready.`
                  : `${tier.name} payment received; activation confirmation is in progress.`,
              );
              router.refresh();
            } else {
              setError(verifyData.error || "Payment received; activation confirmation is pending.");
            }
          } catch {
            setError("Payment received; activation confirmation is pending. Check Billing before paying again.");
          } finally {
            setBusy(null);
          }
        },
      });
      rzp.on("payment.failed", (failed) => {
        setError(failed?.error?.description || "Payment failed. Check Billing before starting another payment.");
        setBusy(null);
      });
      rzp.open();
      modalOpened = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed.");
    } finally {
      if (!modalOpened) setBusy(null);
    }
  }

  async function buyPaygPack(pack: CatalogPackRow) {
    if (busy) return;
    setBusy(pack.code);
    setPaygError("");
    setPaygMessage("");
    let modalOpened = false;
    try {
      const workspaceId = await resolveWorkspaceId();
      await loadRazorpayCheckout();

      const res = await fetch(`/api/billing/create-payg-order?workspaceId=${encodeURIComponent(workspaceId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": `bv_payg_${pack.code}_${crypto.randomUUID()}` },
        body: JSON.stringify({ packCode: pack.code, currency: "INR" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start PAYG checkout.");

      const RazorpayCtor = (window as unknown as {
        Razorpay?: new (opts: Record<string, unknown>) => {
          open: () => void;
          on: (event: string, cb: (resp?: { error?: { description?: string } }) => void) => void;
        };
      }).Razorpay;
      if (!RazorpayCtor) throw new Error("Payment checkout is unavailable. Please retry.");

      const rzp = new RazorpayCtor({
        key: data.keyId,
        order_id: data.orderId,
        name: "Bankverto CA",
        description: pack.name,
        modal: {
          ondismiss: () => {
            setBusy(null);
            router.refresh();
          },
        },
        handler: async (resp: Record<string, string>) => {
          try {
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
            const verifyData = (await verify.json().catch(() => ({}))) as { activated?: boolean; error?: string };
            if (verify.ok) {
              setPaygMessage(
                verifyData.activated
                  ? `${pack.name} added to your CA workspace.`
                  : `${pack.name} payment received; page pack credit confirmation is in progress.`,
              );
              router.refresh();
            } else {
              setPaygError(verifyData.error || "Payment received; page pack credit confirmation is pending.");
            }
          } catch {
            setPaygError("Payment received; page pack credit confirmation is pending. Check Billing before paying again.");
          } finally {
            setBusy(null);
          }
        },
      });
      rzp.on("payment.failed", (failed) => {
        setPaygError(failed?.error?.description || "Payment failed. Check Billing before starting another payment.");
        setBusy(null);
      });
      rzp.open();
      modalOpened = true;
    } catch (e) {
      setPaygError(e instanceof Error ? e.message : "PAYG checkout failed.");
    } finally {
      if (!modalOpened) setBusy(null);
    }
  }

  return (
    <div className="ca-stack">
      <div className="workspace-card ca-card-row-tight">
        <div>
          <span className="caldera-chip-violet ca-chip-mb-sm">
            CA Practice Plans &amp; PAYG Packs
          </span>
          <h1 className="caldera-compact-heading">Upgrade CA Workspace</h1>
          <p className="muted" style={{ marginTop: 4, fontSize: 13 }}>Prices in INR.</p>
        </div>
        <div className="ca-upgrade-toggle" role="group" aria-label="Billing interval">
          <button
            type="button"
            aria-pressed={interval === "monthly"}
            onClick={() => setInterval("monthly")}
            className={`capsule-btn ca-upgrade-toggle-btn ${interval === "monthly" ? "is-monthly" : ""}`}
          >
            {interval === "monthly" && (
              <motion.span
                layoutId="ca-upgrade-interval-thumb"
                className="ca-upgrade-toggle-thumb is-monthly"
                transition={SPRING_MICRO}
                aria-hidden="true"
              />
            )}
            <span className="ca-upgrade-toggle-btn-label">Monthly</span>
          </button>
          <button
            type="button"
            aria-pressed={interval === "yearly"}
            onClick={() => setInterval("yearly")}
            className={`capsule-btn ca-upgrade-toggle-btn ${interval === "yearly" ? "is-yearly" : ""}`}
          >
            {interval === "yearly" && (
              <motion.span
                layoutId="ca-upgrade-interval-thumb"
                className="ca-upgrade-toggle-thumb is-yearly"
                transition={SPRING_MICRO}
                aria-hidden="true"
              />
            )}
            <span className="ca-upgrade-toggle-btn-label">Annual (2 Months Free)</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="status-banner ok ca-card-row-tight">
          <span>{message}</span>
          <Link href="/ca/clients" className="capsule-btn capsule-secondary ca-btn-return">
            Return to statements →
          </Link>
        </div>
      )}
      {interval === "yearly" && (
        <div className="status warn" role="status">
          Annual plans above ₹15,000 are not eligible for UPI AutoPay, and recurring card charges above ₹15,000 typically require authentication (AFA) at renewal unless paid via another supported mandate.
        </div>
      )}
      {error && <div className="status-banner error">{error}</div>}

      {paygBalance && paygBalance.remainingPages > 0 && (
        <div className="workspace-card" role="status">
          <strong>Extra pages balance: {paygBalance.remainingPages.toLocaleString("en-IN")} pages</strong>
          {paygBalance.earliestExpiresAt && (
            <span className="muted" style={{ marginLeft: 10 }}>
              Earliest expiry: {formatExpiryDate(paygBalance.earliestExpiresAt)}
            </span>
          )}
        </div>
      )}

      <div className="ca-upgrade-grid">
        {tiers.length === 0 && <div className="status-banner error">Plans are temporarily unavailable. Retry shortly.</div>}
        {tiers.map((tier) => {
          const rzpReady = interval === "yearly"
            ? (tier.hasAnnualRzpPlan !== false)
            : (tier.hasMonthlyRzpPlan !== false);
          return (
            <div
              key={tier.code}
              className={`${tier.featured ? "caldera-panel-violet" : "workspace-card"} ca-upgrade-card`}
            >
              <div>
                <h2 className="display-font ca-upgrade-title">{tier.name}</h2>
                <div className="display-font ca-upgrade-price">
                  {(interval === "yearly" ? tier.yearly : tier.monthly) ?? "Contact us"}
                </div>
                <ul className="ca-upgrade-features">
                  {tier.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
              {rzpReady ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void subscribe(tier)}
                  className={`capsule-btn ${tier.featured ? "capsule-paper" : "capsule-primary"}`}
                >
                  {busy ? "Starting Checkout…" : `Choose ${tier.name}`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className={`capsule-btn ${tier.featured ? "capsule-paper" : "capsule-secondary"}`}
                >
                  Checkout updating
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Dynamic CA PAYG Page Packs */}
      {packs.length > 0 && (
        <div className="workspace-card">
          <h2 className="display-font ca-card-title-28">
            Pay-As-You-Go Page Packs (12-Month Validity)
          </h2>
          <p className="muted" style={{ marginTop: 4 }}>
            One-time packs scoped to this CA workspace. Used after your monthly quota, FIFO by earliest expiry.
          </p>
          {paygMessage && (
            <div role="status" className="status-banner ok" style={{ marginTop: 12 }}>
              {paygMessage}
            </div>
          )}
          {paygError && (
            <div role="alert" className="status-banner error" style={{ marginTop: 12 }}>
              {paygError}
            </div>
          )}
          <div className="ca-payg-grid" style={{ marginTop: 16 }}>
            {packs.map((pack) => (
              <div key={pack.code} className="ca-payg-card">
                <div>
                  <div className="ca-payg-title">{pack.name}</div>
                  <div className="display-font ca-payg-price">
                    {formatInrFromPaise(pack.amount_inr_paise)}
                  </div>
                  <div className="ca-payg-rate">{formatRatePerPage(pack.amount_inr_paise, pack.pages)}</div>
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
      )}
    </div>
  );
}
