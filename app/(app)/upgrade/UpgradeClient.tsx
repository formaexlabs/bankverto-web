"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { motion } from "framer-motion";
import { SPRING_MICRO } from "@/lib/motion";
import { priceFor, type CurrencyCatalog } from "@/lib/currencies";
import { blockedCheckoutMessage, planTier, UPGRADE_TERMS, type CheckoutState } from "@/lib/checkout-state";

const BILLING_HREF = "/settings?tab=billing#subscriptions";

const PERSONAL_TIERS = [
  {
    code: "personal_free",
    annualCode: "personal_free",
    name: "Free",
    monthlyPaise: 0,
    yearlyPaise: 0,
    monthly: "₹0",
    yearly: "₹0",
    features: ["15 pages / month", "2 uploads / month", "1 bank account", "Top 3 subscriptions", "Clean CSV & Excel export"],
  },
  {
    code: "personal_plus",
    annualCode: "personal_plus_annual",
    name: "Personal Plus",
    monthlyPaise: 19900,
    yearlyPaise: 199000,
    monthly: "₹199/mo",
    yearly: "₹1,990/yr",
    featured: true,
    features: ["150 pages / month", "20 uploads / month", "Up to 4 bank accounts", "Unlimited subscriptions, with Stop tracking and cancellation steps", "CSV + Excel (.xlsx)"],
  },
  {
    code: "personal_pro",
    annualCode: "personal_pro_annual",
    name: "Personal Pro",
    monthlyPaise: 34900,
    yearlyPaise: 349000,
    monthly: "₹349/mo",
    yearly: "₹3,490/yr",
    features: ["500 pages / month", "40 uploads / month", "Unlimited bank accounts", "Unlimited subscriptions, with Stop tracking and cancellation steps", "CSV + Formatted Excel (.xlsx)"],
  },
];

export type HeldSubscription = { state: CheckoutState; planCode: string; planName: string; periodEnd: string | null };

type Props = { currentCode: string | null; held: HeldSubscription | null; resumeCode: string | null };

export default function UpgradeClient({ currentCode, held, resumeCode }: Props) {
  const router = useRouter();
  const [interval, setInterval] = useState<"monthly" | "yearly">((held?.planCode || currentCode || "").endsWith("_annual") ? "yearly" : "monthly");
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [catalog, setCatalog] = useState<CurrencyCatalog | null>(null);
  const [readinessReady, setReadinessReady] = useState<boolean>(true);
  const [readinessMissing, setReadinessMissing] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/billing/currencies", { signal: controller.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || controller.signal.aborted) return;
        if (d.catalog) setCatalog(d.catalog as CurrencyCatalog);
        if (d.readiness && typeof d.readiness.ready === "boolean") {
          setReadinessReady(d.readiness.ready);
          setReadinessMissing(Array.isArray(d.readiness.missing) ? d.readiness.missing : []);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  async function startCheckout(tier: (typeof PERSONAL_TIERS)[number]) {
    if (tier.code === "personal_free" || busyCode || !readinessReady) return;
    const planCode = interval === "yearly" ? tier.annualCode : tier.code;
    setBusyCode(planCode);
    setError("");
    setBlocked(false);
    setMessage("");
    try {
      const idempotencyKey = `bv_${planCode}_${crypto.randomUUID()}`;
      const res = await fetch("/api/billing/create-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ planCode, currency: "INR" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBlocked(data.code === "existing_subscription");
        throw new Error(data.error || "Could not start checkout.");
      }

      const RazorpayCtor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      if (!RazorpayCtor) throw new Error("Razorpay checkout script is loading. Try again.");

      const rzp = new RazorpayCtor({
        key: data.keyId,
        subscription_id: data.subscriptionId,
        name: "Bankverto",
        description: `${tier.name} (${interval})`,
        // A dismissed checkout stays open on the account; reload so the page says so.
        modal: { ondismiss: () => router.refresh() },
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
                ? `${tier.name} activated! Your monthly page allowance is ready.`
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
      setBusyCode(null);
    }
  }

  return (
    <div className="upgrade-stack">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <div className="workspace-card upgrade-header">
        <div>
          <span className="caldera-chip-lemon" style={{ marginBottom: 6 }}>
            Personal Finance Plans
          </span>
          <h1 className="caldera-compact-heading">Upgrade Personal Plan</h1>
        </div>
        <div className="upgrade-toggle" role="group" aria-label="Billing interval">
          <button
            type="button"
            aria-pressed={interval === "monthly"}
            onClick={() => setInterval("monthly")}
            className={`capsule-btn upgrade-toggle-btn${interval === "monthly" ? " is-monthly" : ""}`}
          >
            {interval === "monthly" && (
              <motion.span
                layoutId="personal-upgrade-interval-thumb"
                className="upgrade-toggle-thumb is-monthly"
                transition={SPRING_MICRO}
                aria-hidden="true"
              />
            )}
            <span className="upgrade-toggle-btn-label">Monthly</span>
          </button>
          <button
            type="button"
            aria-pressed={interval === "yearly"}
            onClick={() => setInterval("yearly")}
            className={`capsule-btn upgrade-toggle-btn${interval === "yearly" ? " is-yearly" : ""}`}
          >
            {interval === "yearly" && (
              <motion.span
                layoutId="personal-upgrade-interval-thumb"
                className="upgrade-toggle-thumb is-yearly"
                transition={SPRING_MICRO}
                aria-hidden="true"
              />
            )}
            <span className="upgrade-toggle-btn-label">Annual (2 Months Free)</span>
          </button>
        </div>
      </div>

      {!readinessReady && (
        <div className="status warn" role="status">
          Live checkout is temporarily unavailable{readinessMissing.length ? ` (${readinessMissing.join(", ")})` : ""}.
        </div>
      )}
      {message && (
        <div className="status-banner ok upgrade-banner-ok">
          <span>{message}</span>
          <Link href="/transactions?tab=statements" className="capsule-btn capsule-secondary" style={{ height: 34, padding: "0 14px", fontSize: 13 }}>
            Return to statements →
          </Link>
        </div>
      )}
      {held && (
        <div className="status-banner warn" role="status">
          {held.state === "active" ? `You subscribe to ${held.planName}.` : blockedCheckoutMessage(held.state, held.planName, held.periodEnd)}{" "}
          {planTier(held.planCode) < planTier("personal_pro") && `${UPGRADE_TERMS} `}
          <Link href={BILLING_HREF} className="upgrade-banner-link">Open Billing</Link>
        </div>
      )}
      {error && (
        <div className="status-banner error" role="alert">
          {error}{blocked && <>{" "}<Link href={BILLING_HREF} className="upgrade-banner-link">Open Billing</Link></>}
        </div>
      )}

      <div className="upgrade-grid">
        {PERSONAL_TIERS.map((tier) => {
          const planCode = interval === "yearly" ? tier.annualCode : tier.code;
          const basePaise = interval === "yearly" ? tier.yearlyPaise : tier.monthlyPaise;
          const livePrice = tier.code !== "personal_free" ? priceFor(catalog, "plans", planCode, "INR", basePaise) : null;
          const displayPrice =
            tier.code === "personal_free"
              ? "₹0"
              : livePrice
                ? `₹${Math.round(livePrice.amount_minor / 100).toLocaleString("en-IN")}${interval === "yearly" ? "/yr" : "/mo"}`
                : interval === "yearly"
                  ? tier.yearly
                  : tier.monthly;
          return (
          <div
            key={tier.code}
            className={`${tier.featured ? "caldera-panel-orange" : "workspace-card"} upgrade-card`}
          >
            <div>
              <h2 className="display-font upgrade-card-title">
                {tier.name}
              </h2>
              <div className="display-font tabular-nums upgrade-card-price">
                {displayPrice}
              </div>
              <ul className="upgrade-features">
                {tier.features.map((f) => (
                  <li key={f}>
                    {f}
                  </li>
                ))}
              </ul>
            </div>

            {(() => {
              const isCurrent = currentCode === planCode;
              const currentOtherInterval = !isCurrent && (currentCode === tier.code || currentCode === tier.annualCode);
              const resume = resumeCode === planCode;
              if (isCurrent || currentOtherInterval) {
                return (
                  <span className="workspace-pill grey" style={{ alignSelf: "flex-start" }}>
                    {isCurrent ? "Current plan" : `Current plan (${currentCode === tier.annualCode ? "annual" : "monthly"})`}
                  </span>
                );
              }
              if (tier.code === "personal_free") {
                return <span className="workspace-pill grey" style={{ alignSelf: "flex-start" }}>Free tier</span>;
              }
              // Only a paid plan limits the choice; an unfinished checkout never does.
              if (held && planTier(planCode) <= planTier(held.planCode)) {
                return (
                  <Link href={BILLING_HREF} className="capsule-btn capsule-secondary">
                    Manage in Billing
                  </Link>
                );
              }
              return (
                <button
                  type="button"
                  disabled={busyCode !== null || !readinessReady}
                  onClick={() => void startCheckout(tier)}
                  className={`capsule-btn ${tier.featured ? "capsule-paper" : "capsule-primary"}`}
                >
                  {busyCode === planCode ? "Starting Checkout…" : resume ? `Resume ${tier.name} checkout` : `Upgrade to ${tier.name}`}
                </button>
              );
            })()}
          </div>
          );
        })}
      </div>
    </div>
  );
}
