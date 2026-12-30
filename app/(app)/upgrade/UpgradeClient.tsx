"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { SPRING_MICRO } from "@/lib/motion";
import { loadRazorpayCheckout } from "@/lib/razorpay-checkout";
import {
  formatInrFromPaise,
  formatRatePerPage,
  planFeatureHighlights,
  type CatalogPackRow,
  type CatalogPlanRow,
  type PaygBalanceSummary,
} from "@/lib/billing-catalog";
import { priceFor, type CurrencyCatalog } from "@/lib/currencies";
import { blockedCheckoutMessage, planTier, UPGRADE_TERMS, type CheckoutState } from "@/lib/checkout-state";

const BILLING_HREF = "/settings?tab=billing#subscriptions";

type DisplayTier = {
  code: string;
  annualCode: string;
  name: string;
  monthlyPaise: number;
  yearlyPaise: number;
  hasMonthlyRzpPlan: boolean;
  hasAnnualRzpPlan: boolean;
  featured: boolean;
  features: string[];
};

function buildPersonalTiers(plans: CatalogPlanRow[]): DisplayTier[] {
  const byCode = new Map<string, CatalogPlanRow>();
  for (const p of plans) byCode.set(p.code, p);
  return plans
    .filter((p) => p.family === "personal" && p.billing_interval === "monthly")
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((m) => {
      const annual = byCode.get(`${m.code}_annual`);
      return {
        code: m.code,
        annualCode: annual?.code ?? m.code,
        name: m.name,
        monthlyPaise: m.amount_inr_paise ?? 0,
        yearlyPaise: annual?.amount_inr_paise ?? 0,
        hasMonthlyRzpPlan: Boolean(m.razorpay_plan_id),
        hasAnnualRzpPlan: Boolean(annual?.razorpay_plan_id),
        featured: m.code === "personal_plus",
        features: planFeatureHighlights(m),
      };
    });
}

function formatExpiryDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export type HeldSubscription = { state: CheckoutState; planCode: string; planName: string; periodEnd: string | null };

type Props = {
  plans: CatalogPlanRow[];
  packs: CatalogPackRow[];
  catalogError?: boolean;
  workspaceId: string | null;
  paygBalance: PaygBalanceSummary;
  currentCode: string | null;
  held: HeldSubscription | null;
  resumeCode: string | null;
};

export default function UpgradeClient({
  plans,
  packs,
  catalogError = false,
  workspaceId,
  paygBalance,
  currentCode,
  held,
  resumeCode,
}: Props) {
  const router = useRouter();
  const tiers = buildPersonalTiers(plans);
  const [interval, setInterval] = useState<"monthly" | "yearly">(
    (held?.planCode || currentCode || "").endsWith("_annual") ? "yearly" : "monthly",
  );
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [paygMessage, setPaygMessage] = useState("");
  const [paygError, setPaygError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [catalog, setCatalog] = useState<CurrencyCatalog | null>(null);
  const [readinessReady, setReadinessReady] = useState<boolean>(true);
  const [readinessMissing, setReadinessMissing] = useState<string[]>([]);

  const isPaidPersonal = Boolean(currentCode && currentCode !== "personal_free");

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

  async function startCheckout(tier: DisplayTier) {
    if (tier.code === "personal_free" || busyCode || !readinessReady) return;
    const planCode = interval === "yearly" ? tier.annualCode : tier.code;
    setBusyCode(planCode);
    setError("");
    setBlocked(false);
    setMessage("");
    let modalOpened = false;
    try {
      await loadRazorpayCheckout();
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
        name: "Bankverto",
        description: `${tier.name} (${interval})`,
        modal: {
          ondismiss: () => {
            setBusyCode(null);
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
                  ? `${tier.name} is active. Your monthly page allowance is ready.`
                  : `${tier.name} payment received; activation confirmation is in progress.`,
              );
              router.refresh();
            } else {
              setError(verifyData.error || "Payment received; activation confirmation is pending.");
            }
          } catch {
            setError("Payment received; activation confirmation is pending. Check Billing before paying again.");
          } finally {
            setBusyCode(null);
          }
        },
      });
      rzp.on("payment.failed", (failed) => {
        setError(failed?.error?.description || "Payment failed. Check Billing before starting another payment.");
        setBusyCode(null);
      });
      rzp.open();
      modalOpened = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout failed.");
    } finally {
      if (!modalOpened) setBusyCode(null);
    }
  }

  async function buyPaygPack(pack: CatalogPackRow) {
    if (busyCode || !readinessReady || !isPaidPersonal) return;
    setBusyCode(pack.code);
    setPaygError("");
    setPaygMessage("");
    setBlocked(false);
    let modalOpened = false;
    try {
      await loadRazorpayCheckout();
      const url = workspaceId
        ? `/api/billing/create-payg-order?workspaceId=${encodeURIComponent(workspaceId)}`
        : "/api/billing/create-payg-order";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": `bv_payg_${pack.code}_${crypto.randomUUID()}` },
        body: JSON.stringify({ packCode: pack.code, currency: "INR" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start extra-pages checkout.");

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
        name: "Bankverto",
        description: pack.name,
        modal: {
          ondismiss: () => {
            setBusyCode(null);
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
                  ? `${pack.name} added to your Personal workspace.`
                  : `${pack.name} payment received; page credit confirmation is in progress.`,
              );
              router.refresh();
            } else {
              setPaygError(verifyData.error || "Payment received; page credit confirmation is pending.");
            }
          } catch {
            setPaygError("Payment received; page credit confirmation is pending. Check Billing before paying again.");
          } finally {
            setBusyCode(null);
          }
        },
      });
      rzp.on("payment.failed", (failed) => {
        setPaygError(failed?.error?.description || "Payment failed. Check Billing before starting another payment.");
        setBusyCode(null);
      });
      rzp.open();
      modalOpened = true;
    } catch (e) {
      setPaygError(e instanceof Error ? e.message : "Extra-pages checkout failed.");
    } finally {
      if (!modalOpened) setBusyCode(null);
    }
  }

  return (
    <div className="upgrade-stack">
      <div className="workspace-card upgrade-header">
        <div>
          <span className="caldera-chip-lemon" style={{ marginBottom: 6 }}>
            Personal Finance Plans
          </span>
          <h1 className="caldera-compact-heading">Upgrade Personal Plan</h1>
          <p className="muted" style={{ marginTop: 4, fontSize: 13 }}>Prices in INR.</p>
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

      {catalogError && (
        <div className="status warn" role="alert">
          Live plans could not load. Refresh to try again.
        </div>
      )}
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

      {paygBalance.remainingPages > 0 && (
        <div className="workspace-card" role="status">
          <strong>Extra pages balance: {paygBalance.remainingPages.toLocaleString("en-IN")} pages</strong>
          {paygBalance.earliestExpiresAt && (
            <span className="muted" style={{ marginLeft: 10 }}>
              Earliest expiry: {formatExpiryDate(paygBalance.earliestExpiresAt)}
            </span>
          )}
        </div>
      )}

      <div className="upgrade-grid">
        {tiers.map((tier) => {
          const planCode = interval === "yearly" ? tier.annualCode : tier.code;
          const basePaise = interval === "yearly" ? tier.yearlyPaise : tier.monthlyPaise;
          const rzpReady = tier.code === "personal_free" || (interval === "yearly" ? tier.hasAnnualRzpPlan : tier.hasMonthlyRzpPlan);
          const livePrice = tier.code !== "personal_free" ? priceFor(catalog, "plans", planCode, "INR", basePaise) : null;
          const displayPrice =
            tier.code === "personal_free"
              ? "₹0"
              : livePrice
                ? `₹${Math.round(livePrice.amount_minor / 100).toLocaleString("en-IN")}${interval === "yearly" ? "/yr" : "/mo"}`
                : `${formatInrFromPaise(basePaise)}${interval === "yearly" ? "/yr" : "/mo"}`;
          return (
            <div
              key={tier.code}
              className={`${tier.featured ? "caldera-panel-orange" : "workspace-card"} upgrade-card`}
            >
              <div>
                <h2 className="display-font upgrade-card-title">{tier.name}</h2>
                <div className="display-font tabular-nums upgrade-card-price">{displayPrice}</div>
                <ul className="upgrade-features">
                  {tier.features.map((f) => (
                    <li key={f}>{f}</li>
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
                if (!rzpReady) {
                  return (
                    <button type="button" disabled className={`capsule-btn ${tier.featured ? "capsule-paper" : "capsule-secondary"}`}>
                      Checkout updating
                    </button>
                  );
                }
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

      {/* Personal PAYG Page Packs */}
      {packs.length > 0 && (
        <div className="workspace-card">
          <h2 className="display-font ca-card-title-28">
            Extra Pages (12-Month Validity)
          </h2>
          <p className="muted" style={{ marginTop: 4 }}>
            {isPaidPersonal
              ? "One-time top-up packs scoped to your Personal workspace. Used after your monthly quota, FIFO by earliest expiry."
              : "Upgrade to a paid plan to buy extra pages."}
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
                {isPaidPersonal ? (
                  <button
                    type="button"
                    disabled={busyCode !== null || !readinessReady}
                    onClick={() => void buyPaygPack(pack)}
                    className="capsule-btn capsule-secondary"
                  >
                    {busyCode === pack.code ? "Starting…" : "Buy Pack"}
                  </button>
                ) : (
                  <span className="workspace-pill grey" style={{ alignSelf: "flex-start" }}>
                    Paid plan required
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
